package com.wajahat.serverpulse.verifier;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ContractValidatorsTest {

    private static final String VALID_HEALTH_JSON = """
            {
              "status": "healthy",
              "application": "ServerPulse",
              "version": "1.0.0",
              "database": {
                "engine": "sqlite3",
                "connected": true,
                "schema_version": 1,
                "journal_mode": "wal",
                "foreign_keys_enabled": true
              }
            }
            """;

    private static final String VALID_PROMETHEUS_TEXT = """
            # HELP serverpulse_registered_devices_total Number of devices
            # TYPE serverpulse_registered_devices_total gauge
            serverpulse_registered_devices_total 2.0
            serverpulse_online_devices_total 2.0
            serverpulse_open_alerts_total 0.0
            serverpulse_sqlite_schema_version 1.0
            serverpulse_backend_process_memory_rss_bytes 67108864.0
            serverpulse_http_requests_total{endpoint="/api/v1/health",method="GET",status_code="200"} 14.0
            """;

    @Test
    void acceptsValidServerPulseHealthPayload() {
        List<String> errors = ContractValidators.validateHealthJson(VALID_HEALTH_JSON);
        assertTrue(errors.isEmpty(), "Valid health payload should produce zero errors");
    }

    @Test
    void rejectsDisconnectedOrUnhealthyDatabasePayload() {
        String broken = """
                {
                  "status": "degraded",
                  "application": "ServerPulse",
                  "database": {
                    "connected": false,
                    "schema_version": 0,
                    "foreign_keys_enabled": false
                  }
                }
                """;
        List<String> errors = ContractValidators.validateHealthJson(broken);
        assertEquals(4, errors.size());
    }

    @Test
    void parsesAndValidatesPrometheusExposition() {
        Map<String, Double> parsed = ContractValidators.parsePrometheusMetrics(VALID_PROMETHEUS_TEXT);
        assertEquals(2.0, parsed.get("serverpulse_registered_devices_total"));
        assertEquals(14.0, parsed.get("serverpulse_http_requests_total"));

        List<String> errors = ContractValidators.validatePrometheusExposition(VALID_PROMETHEUS_TEXT);
        assertTrue(errors.isEmpty());

        List<String> missingErrors = ContractValidators.validatePrometheusExposition("unrelated_metric 1.0");
        assertFalse(missingErrors.isEmpty());
    }

    @Test
    void cliVerifiesLiveEmbeddedHttpEndpoints() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/health", exchange -> {
            byte[] bytes = VALID_HEALTH_JSON.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.createContext("/metrics", exchange -> {
            byte[] bytes = VALID_PROMETHEUS_TEXT.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "text/plain");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort();
            int code = DeploymentVerifierCli.executeVerification(url, "all", 3000L);
            assertEquals(0, code);
        } finally {
            server.stop(0);
        }
    }
}
