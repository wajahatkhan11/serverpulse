import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest, formatTimestamp } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  NoticeBanner,
  PageHeader,
  Panel,
  StatusBadge,
} from "../components/DesignSystem";

export function SecurityPage() {
  const { health } = useAuth();
  const clam = health?.integrations?.clamav;

  return (
    <div>
      <PageHeader
        title="Security Scanning (ClamAV Integration)"
        subtitle="Genuine malware scanning with safe quarantine review — never fabricated or auto-deleted"
      />

      <NoticeBanner tone={clam?.available ? "info" : "warning"}>
        <div className="font-semibold">
          ClamAV Engine Status:{" "}
          {clam?.available ? `Ready (${clam.binary})` : "Unavailable — ClamAV Not Installed on Host"}
        </div>
        <div className="mt-1">
          {clam?.available
            ? "clamscan binary verified on PATH. Quick and custom directory scans will execute against genuine ClamAV virus definitions."
            : "ClamAV (clamscan / clamdscan) was not detected on this host PATH. ServerPulse will never report a successful malware scan unless ClamAV actually executes. Install ClamAV and configure freshclam virus definitions, or set SERVERPULSE_CLAMSCAN_BIN in .env."}
        </div>
      </NoticeBanner>

      <Panel title="Scan Execution History" subtitle="Persisted ClamAV scan reports and threat review queue">
        <EmptyState
          title="No ClamAV Scans Executed Yet"
          description="Quick scans, custom directory scans, threat review, and non-destructive quarantine workflows execute against real ClamAV in Milestone 3."
        />
      </Panel>
    </div>
  );
}

export function AlertsPage() {
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, st] = await Promise.all([
        apiRequest("/api/v1/overview"),
        apiRequest("/api/v1/settings"),
      ]);
      setOverview(ov);
      setSettings(st);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading alert history and rules..." />;

  const alerts = overview?.recent_alerts || [];
  const rules = settings?.alert_rules || [];

  return (
    <div>
      <PageHeader
        title="Alerts & Threshold Policies"
        subtitle="SQLite-persisted incident history and configurable evaluation rules"
        actions={
          <Link
            to="/settings"
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Configure Thresholds
          </Link>
        }
      />
      <ErrorBanner message={error} onRetry={load} />

      <div className="space-y-5">
        <Panel title={`Recent Alerts (${alerts.length})`}>
          {!alerts.length ? (
            <EmptyState
              title="No Alerts Recorded"
              description="All monitored systems are within configured thresholds or awaiting initial agent heartbeats."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Severity</th>
                    <th className="py-2 px-3 font-medium">Device</th>
                    <th className="py-2 px-3 font-medium">Alert</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 pl-3 font-medium">Triggered</th>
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
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="py-2 pl-3 text-slate-500">{formatTimestamp(a.triggered_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Active Alert Evaluation Rules">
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
  const { selectedDeviceId } = useAuth();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(Boolean(selectedDeviceId));
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!selectedDeviceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(`/api/v1/devices/${selectedDeviceId}`);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Querying historical time-series readings..." />;

  const series = (detail?.history || []).map((row) => ({
    time: new Date(row.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    cpu: row.cpu_percent,
    ram: row.ram_percent,
    storage: row.storage_percent,
  }));

  return (
    <div>
      <PageHeader
        title="Historical Monitoring"
        subtitle="Time-series charts generated strictly from persisted SQLite metric_snapshots"
      />
      <ErrorBanner message={error} onRetry={load} />

      {!selectedDeviceId ? (
        <EmptyState
          title="No Device Selected for Historical Series"
          description="Register and select a device to view historical CPU, RAM, storage, and network trends."
        />
      ) : !series.length ? (
        <Panel title={`Historical Series — ${detail?.device?.name || selectedDeviceId}`}>
          <EmptyState
            title="Missing Historical Information — No Readings Stored Yet"
            description="No metric snapshots have been persisted for this host yet. Start the monitoring agent to record real historical data."
          />
        </Panel>
      ) : (
        <Panel title={`CPU & Memory Utilization Trend — ${detail?.device?.name}`}>
          <div className="h-72">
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
      )}
    </div>
  );
}
