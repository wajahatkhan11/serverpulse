import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Play, PlusSquare, Server, Square } from "lucide-react";
import { apiRequest, formatTimestamp, formatUptime } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  MetricTile,
  PageHeader,
  Panel,
  StatusBadge,
} from "../components/DesignSystem";

export function OverviewPage() {
  const { liveTick, refreshDevices } = useAuth();
  const [data, setData] = useState(null);
  const [autoLocal, setAutoLocal] = useState(false);
  const [collectingLocal, setCollectingLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest("/api/v1/overview");
      setData(res);
      try {
        const localSt = await apiRequest("/api/v1/agent/local/status");
        setAutoLocal(Boolean(localSt.auto_monitoring));
      } catch (_ignore) {}
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, liveTick]);

  const handleSampleLocalNow = async () => {
    setCollectingLocal(true);
    setError(null);
    try {
      await apiRequest("/api/v1/agent/local/sync", { method: "POST" });
      await Promise.all([loadOverview(), refreshDevices()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setCollectingLocal(false);
    }
  };

  const handleToggleAutoLocal = async () => {
    setCollectingLocal(true);
    setError(null);
    try {
      const res = await apiRequest("/api/v1/agent/local/auto", {
        method: "POST",
        body: JSON.stringify({ enabled: !autoLocal, interval_seconds: 5 }),
      });
      setAutoLocal(Boolean(res.auto_monitoring));
      await Promise.all([loadOverview(), refreshDevices()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setCollectingLocal(false);
    }
  };

  if (loading) return <LoadingState label="Querying ServerPulse SQLite store..." />;

  const summary = data?.summary || {};

  return (
    <div>
      <PageHeader
        title="Infrastructure Overview"
        subtitle={`Operating Mode: ${data?.operating_mode || "centralized"} • Live metrics aggregated from registered hosts`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSampleLocalNow}
              disabled={collectingLocal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
            >
              <Activity className="w-3.5 h-3.5 text-blue-600" />
              <span>{collectingLocal ? "Sampling Host..." : "Sample Local Machine"}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleAutoLocal}
              disabled={collectingLocal}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium ${
                autoLocal
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {autoLocal ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoLocal ? "Live Local Agent: ON (5s)" : "Start Live Local Agent"}</span>
            </button>
            <Link
              to="/onboarding"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>Enroll Remote Host</span>
            </Link>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadOverview} />

      {data?.is_empty_installation && (
        <Panel
          title="Welcome to ServerPulse — Empty Installation Onboarding"
          subtitle="No devices have reported telemetry yet. ServerPulse never populates fake demo values."
          className="mb-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
            <div className="space-y-1 max-w-2xl">
              <p>
                To begin monitoring this workstation or remote Linux/Windows servers, register a host and start the
                lightweight local monitoring agent (<code className="font-mono">python -m agent.serverpulse_agent</code>).
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Supports Standalone local monitoring, Centralized multi-host fleets, and Hybrid Tauri desktop connections.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/onboarding"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium"
              >
                <span>Open Agent Onboarding</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/devices"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
              >
                <Server className="w-3.5 h-3.5" />
                <span>Manage Devices</span>
              </Link>
            </div>
          </div>
        </Panel>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mb-5">
        <MetricTile label="Registered Hosts" value={summary.total_devices ?? 0} />
        <MetricTile
          label="Online Hosts"
          value={summary.online_devices ?? 0}
          status={(summary.online_devices ?? 0) > 0 ? "healthy" : "neutral"}
        />
        <MetricTile
          label="Offline Hosts"
          value={summary.offline_devices ?? 0}
          status={(summary.offline_devices ?? 0) > 0 ? "warning" : "neutral"}
        />
        <MetricTile
          label="Open Alerts"
          value={summary.open_alerts ?? 0}
          status={(summary.open_alerts ?? 0) > 0 ? "critical" : "healthy"}
        />
        <MetricTile
          label="Avg CPU Load"
          value={
            summary.cpu_utilization_percent !== null && summary.cpu_utilization_percent !== undefined
              ? `${summary.cpu_utilization_percent}%`
              : null
          }
        />
        <MetricTile
          label="Avg Memory"
          value={
            summary.ram_utilization_percent !== null && summary.ram_utilization_percent !== undefined
              ? `${summary.ram_utilization_percent}%`
              : null
          }
        />
        <MetricTile
          label="Avg Storage"
          value={
            summary.storage_utilization_percent !== null && summary.storage_utilization_percent !== undefined
              ? `${summary.storage_utilization_percent}%`
              : null
          }
        />
        <MetricTile
          label="Max Host Uptime"
          value={summary.max_uptime_seconds ? formatUptime(summary.max_uptime_seconds) : null}
        />
      </div>

      {/* Registered Fleet Snapshot */}
      <Panel title="Registered Fleet Status" subtitle="Real-time heartbeat and utilization state" className="mb-5">
        {!data?.devices?.length ? (
          <EmptyState
            title="No Registered Devices"
            description="Register your first host via Agent Onboarding or Devices to collect genuine hardware metrics."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Device</th>
                  <th className="py-2 px-3 font-medium">Hostname / IP</th>
                  <th className="py-2 px-3 font-medium">OS</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">CPU</th>
                  <th className="py-2 px-3 font-medium">RAM</th>
                  <th className="py-2 pl-3 font-medium">Last Heartbeat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {data.devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium">
                      <Link to={`/devices/${dev.id}`} className="text-blue-600 dark:text-blue-400 hover:underline">
                        {dev.name}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {dev.hostname} {dev.ip_address ? `(${dev.ip_address})` : ""}
                    </td>
                    <td className="py-2.5 px-3">{dev.os_name}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={dev.status} />
                    </td>
                    <td className="py-2.5 px-3">
                      {dev.latest_metrics ? `${dev.latest_metrics.cpu_percent.toFixed(1)}%` : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      {dev.latest_metrics ? `${dev.latest_metrics.ram_percent.toFixed(1)}%` : "—"}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-500">{formatTimestamp(dev.last_heartbeat_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Alerts & Events Two-Column Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="Recent Alerts" subtitle="Latest threshold violations stored in SQLite">
          {!data?.recent_alerts?.length ? (
            <EmptyState
              title="No Alerts Triggered"
              description="Threshold alerts for CPU, RAM, disk space, SMART health, temperature, and ClamAV appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {data.recent_alerts.map((a) => (
                <li key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{a.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">{a.message}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={a.severity} />
                    <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      {formatTimestamp(a.triggered_at)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Recent Monitoring Events" subtitle="Audit trail of registrations, configuration changes, and logins">
          {!data?.recent_events?.length ? (
            <EmptyState title="No Events Recorded" description="Platform activity events will appear here." />
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {data.recent_events.map((ev) => (
                <li key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 mr-2">
                      {ev.event_type}
                    </span>
                    <span>{ev.summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {formatTimestamp(ev.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
