import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, FolderSearch, Play, ShieldAlert } from "lucide-react";
import { apiRequest, formatTimestamp } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  MetricTile,
  NoticeBanner,
  PageHeader,
  Panel,
  StatusBadge,
} from "../components/DesignSystem";

export function SecurityPage() {
  const { selectedDeviceId } = useAuth();
  const [engine, setEngine] = useState(null);
  const [scans, setScans] = useState([]);
  const [findings, setFindings] = useState([]);
  const [customPath, setCustomPath] = useState("");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadSecurity = useCallback(async () => {
    setError(null);
    try {
      const [st, hist] = await Promise.all([
        apiRequest("/api/v1/security/status"),
        apiRequest("/api/v1/security/scans"),
      ]);
      setEngine(st);
      setScans(hist.scans || []);
      setFindings(hist.findings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const handleRunScan = async (scanType, pathOverride = null) => {
    setScanning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest("/api/v1/security/scans", {
        method: "POST",
        body: JSON.stringify({
          scan_type: scanType,
          target_path: pathOverride,
          device_id: selectedDeviceId || null,
        }),
      });
      if (res.status === "unavailable") {
        setNotice(`ClamAV scan could not run: ${res.error_message}`);
      } else if (res.status === "completed") {
        setNotice(
          `ClamAV ${scanType} scan #${res.id} completed: ${res.files_scanned} file(s) scanned, ${res.infected_count} detection(s).`
        );
      } else {
        setNotice(`Scan #${res.id} finished with status '${res.status}'.`);
      }
      await loadSecurity();
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const handleFindingAction = async (findingId, action) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/security/findings/${findingId}/action`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setNotice(`Applied '${action}' to finding #${findingId}.`);
      await loadSecurity();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingState label="Verifying ClamAV engine and scan history..." />;

  const ready = Boolean(engine?.available && engine?.definitions_ready);

  return (
    <div>
      <PageHeader
        title="Security Scanning (ClamAV Integration)"
        subtitle="Genuine ClamAV execution with non-destructive threat review and quarantine"
      />
      <ErrorBanner message={error} onRetry={loadSecurity} />
      {notice && <NoticeBanner tone={ready ? "info" : "warning"}>{notice}</NoticeBanner>}

      <NoticeBanner tone={ready ? "info" : "warning"}>
        <div className="font-semibold">
          ClamAV Engine Status:{" "}
          {ready
            ? `Ready — ${engine.version} (${engine.binary})`
            : engine?.available
            ? `Binary Installed (${engine.version}) — Virus Definitions Pending`
            : "Unavailable — ClamAV Not Installed on Host"}
        </div>
        <div className="mt-1">
          {ready
            ? `Using signature database at ${engine.database_dir}. Detected files are never auto-deleted; they enter Pending Review for operator Quarantine or Ignore.`
            : engine?.requirement ||
              "Install ClamAV (clamscan) and run freshclam. ServerPulse never reports a completed scan unless ClamAV genuinely executed."}
        </div>
      </NoticeBanner>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <Panel title="Quick Scan" subtitle="Scans the ServerPulse host agent directory with ClamAV">
          <div className="flex items-center justify-between gap-3 text-xs">
            <p className="text-slate-600 dark:text-slate-400">
              Executes <code className="font-mono">clamscan -r</code> against the local agent runtime folder and logs
              genuine file/threat counts in SQLite.
            </p>
            <button
              type="button"
              disabled={scanning}
              onClick={() => handleRunScan("quick")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{scanning ? "Running ClamAV..." : "Run Quick Scan"}</span>
            </button>
          </div>
        </Panel>

        <Panel title="Custom Directory Scan" subtitle="Scan any specific local folder or file path">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRunScan("custom", customPath);
            }}
            className="flex gap-2 text-xs"
          >
            <input
              type="text"
              required
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="e.g. C:\Users\wajer danger\Desktop\Semester 7\Dev ops\Devops final\docs"
              className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 font-mono text-[11px]"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 dark:bg-slate-700 text-white font-medium shrink-0"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>{scanning ? "Scanning..." : "Scan Path"}</span>
            </button>
          </form>
        </Panel>
      </div>

      {findings.length > 0 && (
        <Panel
          title={`Detected Threats Review Queue (${findings.length})`}
          subtitle="Safe review workflow — Quarantine moves file to isolated vault without deleting; Restore returns it"
          className="mb-5"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Scan #</th>
                  <th className="py-2 px-3 font-medium">Threat Signature</th>
                  <th className="py-2 px-3 font-medium">File Path</th>
                  <th className="py-2 px-3 font-medium">Review State</th>
                  <th className="py-2 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {findings.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2 pr-3 font-mono">#{f.scan_id}</td>
                    <td className="py-2 px-3 font-mono text-red-600 dark:text-red-400 font-medium">
                      <ShieldAlert className="w-3.5 h-3.5 inline mr-1" />
                      {f.threat_name}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] break-all">{f.file_path}</td>
                    <td className="py-2 px-3">
                      <StatusBadge
                        status={f.action_status === "pending_review" ? "critical" : "info"}
                        label={f.action_status}
                      />
                    </td>
                    <td className="py-2 pl-3 text-right space-x-1.5">
                      {f.action_status === "pending_review" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFindingAction(f.id, "quarantine")}
                            className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium"
                          >
                            Quarantine
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFindingAction(f.id, "ignore")}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                          >
                            Ignore
                          </button>
                        </>
                      )}
                      {f.action_status === "quarantined" && (
                        <button
                          type="button"
                          onClick={() => handleFindingAction(f.id, "restore")}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                        >
                          Restore File
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title={`Scan Execution History (${scans.length})`} subtitle="Persisted ClamAV scan records in SQLite">
        {!scans.length ? (
          <EmptyState
            title="No ClamAV Scans Executed Yet"
            description="Run a Quick Scan or Custom Directory Scan above to execute ClamAV and record real results."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Target Path</th>
                  <th className="py-2 px-3 font-medium">Engine</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">Files / Detections</th>
                  <th className="py-2 pl-3 font-medium">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {scans.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-mono">#{s.id}</td>
                    <td className="py-2 px-3 capitalize">{s.scan_type}</td>
                    <td className="py-2 px-3 font-mono text-[11px] break-all">{s.target_path}</td>
                    <td className="py-2 px-3">{s.scanner_engine}</td>
                    <td className="py-2 px-3">
                      <StatusBadge
                        status={
                          s.status === "completed"
                            ? s.infected_count > 0
                              ? "critical"
                              : "healthy"
                            : s.status === "unavailable"
                            ? "warning"
                            : "offline"
                        }
                        label={s.status}
                      />
                    </td>
                    <td className="py-2 px-3">
                      {s.files_scanned} scanned /{" "}
                      <span className={s.infected_count > 0 ? "text-red-600 font-semibold" : ""}>
                        {s.infected_count} infected
                      </span>
                    </td>
                    <td className="py-2 pl-3 text-slate-500">{formatTimestamp(s.completed_at || s.started_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

export function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [rules, setRules] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [al, st] = await Promise.all([
        apiRequest(`/api/v1/alerts?alert_status=${filter}`),
        apiRequest("/api/v1/settings"),
      ]);
      setAlerts(al.alerts || []);
      setRules(st.alert_rules || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTransition = async (alertId, action) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/alerts/${alertId}/${action}`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingState label="Loading alert history and rules..." />;

  return (
    <div>
      <PageHeader
        title="Alerts & Threshold Policies"
        subtitle="SQLite-persisted incident history, acknowledgement workflow, and evaluation rules"
        actions={
          <div className="flex items-center gap-2">
            {["all", "open", "acknowledged", "resolved"].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize border ${
                  filter === tab
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab}
              </button>
            ))}
            <Link
              to="/settings"
              className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              Edit Rules
            </Link>
          </div>
        }
      />
      <ErrorBanner message={error} onRetry={load} />

      <div className="space-y-5">
        <Panel title={`Alerts (${alerts.length})`}>
          {!alerts.length ? (
            <EmptyState
              title="No Matching Alerts"
              description="No alerts match the selected lifecycle filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Severity</th>
                    <th className="py-2 px-3 font-medium">Host</th>
                    <th className="py-2 px-3 font-medium">Alert Details</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">Triggered</th>
                    <th className="py-2 pl-3 font-medium text-right">Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {alerts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-3">
                        <StatusBadge status={a.severity} />
                      </td>
                      <td className="py-2 px-3 font-medium">{a.device_name || "Platform"}</td>
                      <td className="py-2 px-3">
                        <div className="font-medium">{a.title}</div>
                        <div className="text-slate-500">{a.message}</div>
                      </td>
                      <td className="py-2 px-3">
                        <StatusBadge status={a.status === "resolved" ? "healthy" : a.status} label={a.status} />
                      </td>
                      <td className="py-2 px-3 text-slate-500">{formatTimestamp(a.triggered_at)}</td>
                      <td className="py-2 pl-3 text-right space-x-1.5">
                        {a.status === "open" && (
                          <button
                            type="button"
                            onClick={() => handleTransition(a.id, "acknowledge")}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Acknowledge
                          </button>
                        )}
                        {a.status !== "resolved" && (
                          <button
                            type="button"
                            onClick={() => handleTransition(a.id, "resolve")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                          >
                            <Check className="w-3 h-3" /> Resolve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Configured Alert Evaluation Rules">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Rule</th>
                  <th className="py-2 px-3 font-medium">Metric</th>
                  <th className="py-2 px-3 font-medium">Condition</th>
                  <th className="py-2 px-3 font-medium">Severity</th>
                  <th className="py-2 pl-3 font-medium">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rules.map((r) => (
                  <tr key={r.rule_key}>
                    <td className="py-2 pr-3 font-medium">{r.name}</td>
                    <td className="py-2 px-3 font-mono text-[11px]">{r.metric_type}</td>
                    <td className="py-2 px-3 font-mono">
                      {r.operator} {r.threshold}
                    </td>
                    <td className="py-2 px-3">
                      <StatusBadge status={r.severity} />
                    </td>
                    <td className="py-2 pl-3">
                      <StatusBadge status={r.enabled ? "online" : "offline"} label={r.enabled ? "Enabled" : "Disabled"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function HistoryPage() {
  const { selectedDeviceId, liveTick } = useAuth();
  const [histData, setHistData] = useState(null);
  const [limit, setLimit] = useState(120);
  const [loading, setLoading] = useState(Boolean(selectedDeviceId));
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!selectedDeviceId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await apiRequest(`/api/v1/devices/${selectedDeviceId}/history?limit=${limit}`);
      setHistData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId, limit]);

  useEffect(() => {
    load();
  }, [load, liveTick]);

  if (loading) return <LoadingState label="Querying historical time-series readings..." />;

  const series = (histData?.series || []).map((row) => ({
    time: new Date(row.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    cpu: row.cpu_percent,
    ram: row.ram_percent,
    storage: row.storage_percent,
    up_kbps: row.net_upload_bps ? Number((row.net_upload_bps / 1024).toFixed(1)) : 0,
    down_kbps: row.net_download_bps ? Number((row.net_download_bps / 1024).toFixed(1)) : 0,
    gpu_temp: row.gpu_temp_celsius,
  }));

  return (
    <div>
      <PageHeader
        title="Historical Monitoring"
        subtitle="Real stored time-series charts for CPU, RAM, Storage, Network, and Device Availability"
        actions={
          <div className="flex items-center gap-1.5 text-xs">
            {[60, 120, 300].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLimit(n)}
                className={`px-2.5 py-1 rounded border font-medium ${
                  limit === n
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-300 dark:border-slate-700"
                }`}
              >
                Last {n} samples
              </button>
            ))}
          </div>
        }
      />
      <ErrorBanner message={error} onRetry={load} />

      {!selectedDeviceId ? (
        <EmptyState
          title="No Device Selected for Historical Series"
          description="Select or sample a host to inspect stored historical CPU, RAM, storage, and network trends."
        />
      ) : !series.length ? (
        <Panel title={`Historical Series — ${histData?.device?.name || selectedDeviceId}`}>
          <EmptyState
            title="Missing Historical Information — No Readings Stored Yet"
            description="No metric snapshots have been persisted for this host yet. Start the monitoring agent to record real historical data."
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile label="Total Stored Snapshots" value={histData.total_stored_readings} />
            <MetricTile label="Displayed Window" value={`${histData.returned_readings} samples`} />
            <MetricTile
              label="Current Availability"
              value={histData.availability?.current_status?.toUpperCase()}
              status={histData.availability?.current_status === "online" ? "healthy" : "warning"}
            />
            <MetricTile
              label="Recorded Offline Incidents"
              value={histData.availability?.offline_incidents_recorded ?? 0}
            />
          </div>

          <Panel title={`CPU & Memory Utilization (%) — ${histData.device.name}`}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip />
                  <Line type="monotone" dataKey="cpu" stroke="#2563eb" strokeWidth={2} dot={false} name="CPU %" />
                  <Line type="monotone" dataKey="ram" stroke="#10b981" strokeWidth={2} dot={false} name="RAM %" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title="Network Throughput History (KB/s)">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit=" KB/s" />
                    <Tooltip />
                    <Area type="monotone" dataKey="down_kbps" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.15} name="Download KB/s" />
                    <Area type="monotone" dataKey="up_kbps" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.15} name="Upload KB/s" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Filesystem Usage (%) & GPU Thermal (°C)">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="storage" stroke="#8b5cf6" strokeWidth={2} dot={false} name="Storage %" />
                    <Line type="monotone" dataKey="gpu_temp" stroke="#ef4444" strokeWidth={2} dot={false} name="GPU Temp °C" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
