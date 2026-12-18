package com.wajahat.serverpulse.verifier;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

/**
 * CLI executed by Jenkins CI/CD stages to verify deployed ServerPulse health and Prometheus metrics.
 */
public final class DeploymentVerifierCli {

    private DeploymentVerifierCli() {
    }

    public static void main(String[] args) {
        String baseUrl = "http://127.0.0.1:8000";
        String mode = "all";
        long maxLatencyMs = 5000L;

        for (int i = 0; i < args.length; i++) {
            switch (args[i]) {
                case "--base-url":
                    if (i + 1 < args.length) {
                        baseUrl = args[++i].replaceAll("/+$", "");
                    }
                    break;
                case "--mode":
                    if (i + 1 < args.length) {
                        mode = args[++i];
                    }
                    break;
                case "--max-latency-ms":
                    if (i + 1 < args.length) {
                        maxLatencyMs = Long.parseLong(args[++i]);
                    }
                    break;
                default:
                    break;
            }
        }

        int exitCode = executeVerification(baseUrl, mode, maxLatencyMs);
        if (exitCode != 0) {
            System.exit(exitCode);
        }
    }

    public static int executeVerification(String baseUrl, String mode, long maxLatencyMs) {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();

        try {
            if ("all".equalsIgnoreCase(mode) || "health".equalsIgnoreCase(mode)) {
                long t0 = System.currentTimeMillis();
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(baseUrl + "/api/v1/health"))
                        .timeout(Duration.ofSeconds(8))
                        .GET()
                        .build();
                HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
                long elapsed = System.currentTimeMillis() - t0;

                if (res.statusCode() != 200) {
                    System.err.println("[FAIL] Health endpoint returned HTTP " + res.statusCode());
                    return 1;
                }
                if (elapsed > maxLatencyMs) {
                    System.err.println("[FAIL] Health latency " + elapsed + "ms exceeded SLA " + maxLatencyMs + "ms");
                    return 1;
                }
                List<String> errs = ContractValidators.validateHealthJson(res.body());
                if (!errs.isEmpty()) {
                    errs.forEach(e -> System.err.println("[FAIL] " + e));
                    return 1;
                }
                System.out.println("[PASS] /api/v1/health contract verified in " + elapsed + "ms");
            }

            if ("all".equalsIgnoreCase(mode) || "metrics".equalsIgnoreCase(mode)) {
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(baseUrl + "/metrics"))
                        .timeout(Duration.ofSeconds(8))
                        .GET()
                        .build();
                HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() != 200) {
                    System.err.println("[FAIL] Prometheus /metrics returned HTTP " + res.statusCode());
                    return 1;
                }
                List<String> errs = ContractValidators.validatePrometheusExposition(res.body());
                if (!errs.isEmpty()) {
                    errs.forEach(e -> System.err.println("[FAIL] " + e));
                    return 1;
                }
                System.out.println("[PASS] Prometheus /metrics exposition contract verified");
            }
            return 0;
        } catch (Exception ex) {
            System.err.println("[FAIL] Verification request failed: " + ex.getMessage());
            return 1;
        }
    }
}
