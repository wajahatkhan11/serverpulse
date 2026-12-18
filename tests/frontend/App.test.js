import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../frontend/src/context/AuthContext";
import { AppRoutes } from "../../frontend/src/App";

function renderWithRouter(initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("ServerPulse Milestone 1 Frontend Foundation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test("renders Initial Administrator Setup when installation has zero users", async () => {
    global.fetch.mockImplementation((url) => {
      if (url.endsWith("/api/v1/health")) {
        return Promise.resolve({
          ok: true,
          headers: { get: () => "application/json" },
          json: () =>
            Promise.resolve({
              status: "healthy",
              version: "1.0.0",
              operating_mode: "centralized",
              integrations: { clamav: { available: false }, smartctl: { available: false } },
            }),
        });
      }
      if (url.endsWith("/api/v1/auth/status")) {
        return Promise.resolve({
          ok: true,
          headers: { get: () => "application/json" },
          json: () => Promise.resolve({ initialized: false, user_count: 0 }),
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderWithRouter();

    expect(await screen.findByText(/Initial Administrator Setup/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Initialize Administrator & Continue/i })).toBeInTheDocument();
  });

  test("renders honest empty-installation overview and navigates across required pages", async () => {
    window.localStorage.setItem("sp_access_token", "valid-test-jwt");

    global.fetch.mockImplementation((url) => {
      const jsonOk = (payload) =>
        Promise.resolve({
          ok: true,
          headers: { get: () => "application/json" },
          json: () => Promise.resolve(payload),
        });

      if (url.endsWith("/api/v1/health")) {
        return jsonOk({
          status: "healthy",
          version: "1.0.0",
          operating_mode: "centralized",
          integrations: {
            psutil: { available: true },
            nvidia_smi: { available: true, binary: "nvidia-smi" },
            smartctl: { available: false },
            clamav: { available: false },
          },
        });
      }
      if (url.endsWith("/api/v1/auth/status")) {
        return jsonOk({ initialized: true, user_count: 1 });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return jsonOk({ user: { id: 1, username: "wajahat", role: "admin" } });
      }
      if (url.endsWith("/api/v1/devices")) {
        return jsonOk({ devices: [], total: 0 });
      }
      if (url.endsWith("/api/v1/overview")) {
        return jsonOk({
          is_empty_installation: true,
          operating_mode: "centralized",
          summary: {
            total_devices: 0,
            online_devices: 0,
            offline_devices: 0,
            open_alerts: 0,
            cpu_utilization_percent: null,
            ram_utilization_percent: null,
            storage_utilization_percent: null,
            max_uptime_seconds: null,
          },
          devices: [],
          recent_alerts: [],
          recent_events: [],
        });
      }
      if (url.includes("/api/v1/agent/local/status")) {
        return jsonOk({ auto_monitoring: false, interval_seconds: 5 });
      }
      if (url.includes("/api/v1/security/status")) {
        return jsonOk({
          available: false,
          definitions_ready: false,
          binary: null,
          requirement: "Install ClamAV (clamscan) and initialize signature definitions via freshclam.",
        });
      }
      if (url.includes("/api/v1/security/scans")) {
        return jsonOk({ scans: [], findings: [] });
      }
      if (url.includes("/api/v1/alerts")) {
        return jsonOk({ alerts: [] });
      }
      if (url.includes("/api/v1/processes")) {
        return jsonOk({
          processes: [
            {
              pid: 1234,
              name: "python.exe",
              username: "wajahat",
              status: "running",
              cpu_percent: 2.5,
              memory_percent: 1.2,
              memory_rss_bytes: 52428800,
              protected: false,
            },
          ],
          services: [],
          process_count: 1,
          service_count: 0,
        });
      }
      if (url.endsWith("/api/v1/settings")) {
        return jsonOk({
          operating_mode: "centralized",
          database: { current_version: 1, journal_mode: "wal", foreign_keys_enabled: true },
          integrations: { clamav: { available: false } },
          alert_rules: [
            {
              rule_key: "high_cpu",
              name: "High CPU Utilization",
              metric_type: "cpu_percent",
              operator: ">=",
              threshold: 85,
              severity: "warning",
              enabled: 1,
              cooldown_seconds: 120,
            },
          ],
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderWithRouter(["/"]);

    expect(
      await screen.findByText(/Welcome to ServerPulse — Empty Installation Onboarding/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText("No reading").length).toBeGreaterThanOrEqual(3);

    // Navigate to Security Scanning and verify honest ClamAV unavailability banner
    fireEvent.click(screen.getByRole("link", { name: /Security Scanning/i }));
    expect(
      await screen.findByText(/Unavailable — ClamAV Not Installed on Host/i)
    ).toBeInTheDocument();

    // Navigate to Storage Health and verify smartctl notice
    fireEvent.click(screen.getByRole("link", { name: /Storage Health/i }));
    expect(
      await screen.findByText(/Strict separation between logical OS filesystem capacity/i)
    ).toBeInTheDocument();

    // Navigate to Processes and verify confirmation modal appears before process termination
    fireEvent.click(screen.getByRole("link", { name: /Processes/i }));
    expect(await screen.findByText("python.exe")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Terminate/i }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(/Terminate Process python\.exe/i);
    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));

    // Navigate to Settings and verify SQLite schema & alert rules render
    fireEvent.click(screen.getByRole("link", { name: /Settings/i }));
    expect(await screen.findByText(/High CPU Utilization/i)).toBeInTheDocument();
  });

  test("displays clear backend connection error banner when FastAPI is unreachable", async () => {
    global.fetch.mockRejectedValue(new Error("Network down"));

    renderWithRouter(["/"]);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Cannot reach ServerPulse backend/i);
    });
  });
});
