import React, { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, Monitor, Save, Terminal } from "lucide-react";
import { apiRequest, getApiBaseUrl, setApiBaseUrl } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  ErrorBanner,
  LoadingState,
  NoticeBanner,
  PageHeader,
  Panel,
  StatusBadge,
} from "../components/DesignSystem";

export function OnboardingPage() {
  const { refreshDevices } = useAuth();
  const [hostLabel, setHostLabel] = useState("Local-Workstation");
  const [hostname, setHostname] = useState("WAJAHAT-WIN11");
  const [osName, setOsName] = useState("Windows 11");
  const [mode, setMode] = useState("hybrid");
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleEnroll = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest("/api/v1/devices/register", {
        method: "POST",
        body: JSON.stringify({
          name: hostLabel.trim(),
          hostname: hostname.trim(),
          os_name: osName.trim(),
          mode,
          is_local: mode !== "agent",
        }),
      });
      setIssued(res);
      await refreshDevices();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const serverUrl = getApiBaseUrl();
  const tokenPlaceholder = issued?.agent_token || "<ISSUED_AGENT_TOKEN>";
  const psCommand = `$env:SERVERPULSE_SERVER_URL="${serverUrl}"; $env:SERVERPULSE_AGENT_TOKEN="${tokenPlaceholder}"; .\\.venv\\Scripts\\python.exe -m agent.serverpulse_agent`;

  return (
    <div>
      <PageHeader
        title="Agent Onboarding"
        subtitle="Enroll a local machine or remote Linux/Windows server into ServerPulse"
      />
      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="1. Generate Host Enrollment Token" subtitle="Issues a SHA-256 hashed device credential in SQLite">
          <form onSubmit={handleEnroll} className="space-y-3 text-xs">
            <div>
              <label htmlFor="onboard-name" className="block font-medium mb-1">
                Device Display Name
              </label>
              <input
                id="onboard-name"
                required
                value={hostLabel}
                onChange={(e) => setHostLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
              />
            </div>
            <div>
              <label htmlFor="onboard-hostname" className="block font-medium mb-1">
                System Hostname
              </label>
              <input
                id="onboard-hostname"
                required
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="onboard-os" className="block font-medium mb-1">
                  Operating System
                </label>
                <input
                  id="onboard-os"
                  required
                  value={osName}
                  onChange={(e) => setOsName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
                />
              </div>
              <div>
                <label htmlFor="onboard-mode" className="block font-medium mb-1">
                  Agent Deployment Mode
                </label>
                <select
                  id="onboard-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
                >
                  <option value="standalone">Standalone (Local Machine)</option>
                  <option value="agent">Centralized Remote Agent</option>
                  <option value="hybrid">Hybrid (Local + Central)</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              {submitting ? "Generating Token..." : "Register Host & Generate Agent Token"}
            </button>
          </form>

          {issued && (
            <div className="mt-4 p-3 rounded border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40 text-xs">
              <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                Registered {issued.device.name} ({issued.device.id})
              </div>
              <div className="mt-1 font-mono break-all text-[11px]">{issued.agent_token}</div>
            </div>
          )}
        </Panel>

        <Panel title="2. Launch Lightweight Host Agent" subtitle="Runs directly on host OS to access real hardware sensors">
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 dark:text-slate-400">
              Run the monitoring agent natively on the host machine (not inside an isolated container) so{" "}
              <code className="font-mono">psutil</code>, <code className="font-mono">nvidia-smi</code>,{" "}
              <code className="font-mono">smartctl</code>, and <code className="font-mono">clamscan</code> can access
              genuine hardware telemetry.
            </p>
            <div className="p-3 rounded bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
              <div className="flex items-center justify-between text-slate-400 mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Terminal className="w-3.5 h-3.5" /> Windows PowerShell
                </span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(psCommand)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <Copy className="w-3 h-3" /> Copy Command
                </button>
              </div>
              <code>{psCommand}</code>
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="3. ServerPulse Tauri Desktop Application (Hybrid Local & Remote Client)"
        subtitle="Native Windows desktop shell reusing the React monitoring UI via Tauri v2"
        className="mt-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1 max-w-2xl text-slate-600 dark:text-slate-400">
            <p className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Monitor className="w-4 h-4 text-blue-600" />
              <span>Hybrid Desktop Architecture</span>
            </p>
            <p>
              The ServerPulse desktop client (<code className="font-mono">desktop/src-tauri</code>) packages this exact
              React dashboard into a lightweight native WebView2 binary capable of switching between a local
              Standalone FastAPI instance (<code className="font-mono">http://127.0.0.1:8000</code>) and any remote
              ServerPulse server.
            </p>
          </div>
          <a
            href="https://github.com/wajahatkhan11/serverpulse/actions/workflows/tauri-desktop-build.yml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium shrink-0"
          >
            <span>Download Windows Desktop Build</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </Panel>
    </div>
  );
}

export function SettingsPage() {
  const { refreshHealthAndStatus } = useAuth();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savedNotice, setSavedNotice] = useState(null);
  const [endpointUrl, setEndpointUrl] = useState(getApiBaseUrl());

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest("/api/v1/settings");
      setSettings(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleModeChange = async (newMode) => {
    setError(null);
    setSavedNotice(null);
    try {
      await apiRequest("/api/v1/settings/mode", {
        method: "PUT",
        body: JSON.stringify({ operating_mode: newMode }),
      });
      setSavedNotice(`Operating mode updated to '${newMode}'.`);
      await Promise.all([loadSettings(), refreshHealthAndStatus()]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRuleSave = async (rule) => {
    setError(null);
    setSavedNotice(null);
    try {
      await apiRequest(`/api/v1/settings/alert-rules/${rule.rule_key}`, {
        method: "PUT",
        body: JSON.stringify({
          threshold: Number(rule.threshold),
          enabled: Boolean(rule.enabled),
          severity: rule.severity,
          cooldown_seconds: Number(rule.cooldown_seconds),
        }),
      });
      setSavedNotice(`Saved threshold policy for '${rule.name}'.`);
      await loadSettings();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateLocalRuleField = (ruleKey, field, value) => {
    setSettings((prev) => ({
      ...prev,
      alert_rules: prev.alert_rules.map((r) => (r.rule_key === ruleKey ? { ...r, [field]: value } : r)),
    }));
  };

  const handleEndpointApply = async () => {
    setApiBaseUrl(endpointUrl);
    setSavedNotice(`Target ServerPulse API endpoint set to ${getApiBaseUrl()}.`);
    await Promise.all([refreshHealthAndStatus(), loadSettings()]);
  };

  if (loading) return <LoadingState label="Loading ServerPulse configuration..." />;

  return (
    <div>
      <PageHeader
        title="Platform Settings"
        subtitle="Operating architecture mode, Hybrid server target, SQLite schema status, and alert rules"
      />
      <ErrorBanner message={error} onRetry={loadSettings} />
      {savedNotice && <NoticeBanner tone="info">{savedNotice}</NoticeBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <Panel title="Architecture Operating Mode" subtitle="Supports Standalone, Centralized, and Hybrid topologies">
          <div className="flex flex-wrap gap-2 text-xs">
            {["standalone", "centralized", "hybrid"].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeChange(m)}
                className={`px-3 py-1.5 rounded border font-medium capitalize ${
                  settings?.operating_mode === m
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {m} Mode
              </button>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
            <label htmlFor="hybrid-api-url" className="block font-medium mb-1">
              Connected ServerPulse Backend URL (Web &amp; Tauri Hybrid Target)
            </label>
            <div className="flex gap-2">
              <input
                id="hybrid-api-url"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={handleEndpointApply}
                className="px-3 py-1.5 rounded bg-slate-800 text-white dark:bg-slate-700 hover:opacity-90 font-medium"
              >
                Connect
              </button>
            </div>
          </div>
        </Panel>

        <Panel title="SQLite Storage & Detected Host Integrations">
          <div className="text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">SQLite Schema Version</span>
              <span className="font-mono font-medium">v{settings?.database?.current_version}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Journal / Foreign Keys</span>
              <span className="font-mono">
                {settings?.database?.journal_mode?.toUpperCase()} / FK{" "}
                {settings?.database?.foreign_keys_enabled ? "ON" : "OFF"}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              {Object.entries(settings?.integrations || {}).map(([key, info]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="font-mono">{key}</span>
                  <StatusBadge
                    status={info.available ? "healthy" : "unavailable"}
                    label={info.available ? "Available" : "Not Installed"}
                  />
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Configurable Alert Thresholds" subtitle="Persisted directly in SQLite alert_rules">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-medium">Rule Name</th>
                <th className="py-2 px-3 font-medium">Threshold</th>
                <th className="py-2 px-3 font-medium">Severity</th>
                <th className="py-2 px-3 font-medium">Enabled</th>
                <th className="py-2 pl-3 font-medium text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(settings?.alert_rules || []).map((rule) => (
                <tr key={rule.rule_key}>
                  <td className="py-2 pr-3 font-medium">
                    {rule.name}{" "}
                    <span className="text-slate-400 font-mono text-[11px]">
                      ({rule.metric_type} {rule.operator})
                    </span>
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      step="0.5"
                      aria-label={`Threshold for ${rule.name}`}
                      value={rule.threshold}
                      onChange={(e) => updateLocalRuleField(rule.rule_key, "threshold", e.target.value)}
                      className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <select
                      aria-label={`Severity for ${rule.name}`}
                      value={rule.severity}
                      onChange={(e) => updateLocalRuleField(rule.rule_key, "severity", e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
                    >
                      <option value="info">info</option>
                      <option value="warning">warning</option>
                      <option value="critical">critical</option>
                    </select>
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="checkbox"
                      aria-label={`Enable ${rule.name}`}
                      checked={Boolean(rule.enabled)}
                      onChange={(e) => updateLocalRuleField(rule.rule_key, "enabled", e.target.checked ? 1 : 0)}
                    />
                  </td>
                  <td className="py-2 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleRuleSave(rule)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium"
                    >
                      <Save className="w-3 h-3" /> Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
