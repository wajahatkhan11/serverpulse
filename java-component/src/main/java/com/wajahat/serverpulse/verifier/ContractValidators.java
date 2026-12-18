package com.wajahat.serverpulse.verifier;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Validates ServerPulse /api/v1/health JSON contracts and /metrics Prometheus exposition payloads.
 */
public final class ContractValidators {

    private static final List<String> REQUIRED_PROMETHEUS_METRICS = List.of(
            "serverpulse_registered_devices_total",
            "serverpulse_online_devices_total",
            "serverpulse_open_alerts_total",
            "serverpulse_sqlite_schema_version",
            "serverpulse_backend_process_memory_rss_bytes"
    );

    private ContractValidators() {
    }

    public static List<String> validateHealthJson(String rawJson) {
        List<String> errors = new ArrayList<>();
        if (rawJson == null || rawJson.isBlank()) {
            errors.add("Health payload is empty.");
            return errors;
        }
        JsonObject root;
        try {
            JsonElement parsed = JsonParser.parseString(rawJson);
            if (!parsed.isJsonObject()) {
                errors.add("Health payload root must be a JSON object.");
                return errors;
            }
            root = parsed.getAsJsonObject();
        } catch (Exception ex) {
            errors.add("Invalid JSON in health response: " + ex.getMessage());
            return errors;
        }

        String status = getString(root, "status");
        if (!"healthy".equals(status)) {
            errors.add("Expected status='healthy', observed='" + status + "'.");
        }

        String app = getString(root, "application");
        if (app == null || app.isBlank()) {
            errors.add("Missing application name in health payload.");
        }

        if (!root.has("database") || !root.get("database").isJsonObject()) {
            errors.add("Missing database status object.");
        } else {
            JsonObject db = root.getAsJsonObject("database");
            if (!getBoolean(db, "connected")) {
                errors.add("SQLite database reported connected=false.");
            }
            if (getInt(db, "schema_version") < 1) {
                errors.add("SQLite schema_version must be >= 1.");
            }
            if (!getBoolean(db, "foreign_keys_enabled")) {
                errors.add("SQLite foreign_keys_enabled must be true.");
            }
        }
        return errors;
    }

    public static Map<String, Double> parsePrometheusMetrics(String expositionText) {
        Map<String, Double> metrics = new LinkedHashMap<>();
        if (expositionText == null || expositionText.isBlank()) {
            return metrics;
        }
        for (String rawLine : expositionText.split("\\r?\\n")) {
            String line = rawLine.trim();
            if (line.isEmpty() || line.startsWith("#")) {
                continue;
            }
            int valueSep = line.lastIndexOf(' ');
            if (valueSep <= 0) {
                continue;
            }
            String nameAndLabels = line.substring(0, valueSep).trim();
            String valToken = line.substring(valueSep + 1).trim();
            int braceIdx = nameAndLabels.indexOf('{');
            String baseName = braceIdx > 0 ? nameAndLabels.substring(0, braceIdx) : nameAndLabels;
            try {
                double val = Double.parseDouble(valToken);
                if (Double.isFinite(val)) {
                    metrics.putIfAbsent(baseName, val);
                }
            } catch (NumberFormatException ignored) {
                // Skip non-numeric timestamp or malformed sample tokens
            }
        }
        return metrics;
    }

    public static List<String> validatePrometheusExposition(String expositionText) {
        List<String> errors = new ArrayList<>();
        Map<String, Double> parsed = parsePrometheusMetrics(expositionText);
        if (parsed.isEmpty()) {
            errors.add("No valid Prometheus metric samples parsed from /metrics.");
            return errors;
        }
        for (String required : REQUIRED_PROMETHEUS_METRICS) {
            if (!parsed.containsKey(required)) {
                errors.add("Missing required Prometheus metric: " + required);
            } else if (parsed.get(required) < 0.0) {
                errors.add("Metric " + required + " reported negative value: " + parsed.get(required));
            }
        }
        Double schemaVer = parsed.get("serverpulse_sqlite_schema_version");
        if (schemaVer != null && schemaVer < 1.0) {
            errors.add("serverpulse_sqlite_schema_version must be >= 1.0");
        }
        return errors;
    }

    private static String getString(JsonObject obj, String key) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsString() : null;
    }

    private static boolean getBoolean(JsonObject obj, String key) {
        return obj.has(key) && !obj.get(key).isJsonNull() && obj.get(key).getAsBoolean();
    }

    private static int getInt(JsonObject obj, String key) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsInt() : 0;
    }
}
