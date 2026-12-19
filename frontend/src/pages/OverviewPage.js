import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Cpu, HardDrive, Monitor, Play, PlusSquare, Square } from "lucide-react";
import { apiRequest, formatBytes, formatTimestamp, formatUptime } from "../api/client";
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
  const { liveTick, selectedDeviceId, refreshDevices } = useAuth();
  const [data, setData] = useState(null);
  const [deviceDetail, setDeviceDetail] = useState(null);
  const [autoLocal, setAutoLocal] = useState(false);
  const [collectingLocal, setCollectingLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest("/api/v1/overview");
      setData(res);

      const activeId =
        selectedDeviceId ||
        res.devices?.find((d) => d.status === "online")?.id ||
        res.devices?.[0]?.id;

      if (activeId) {
        try {
          const det = await apiRequest(`/api/v1/devices/${activeId}`);
          setDeviceDetail(det);
        } catch (_ignore) {}
      } else {
        setDeviceDetail(null);
      }

      try {
        const localSt = await apiRequest("/api/v1/agent/local/status");
        setAutoLocal(Boolean(localSt.auto_monitoring));
      } catch (_ignore) {}
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedDeviceId]);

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

  if (loading) return <LoadingState label="Detecting PC hardware & loading live metrics..." />;

  const summary = data?.summary || {};
  const dev = deviceDetail?.device;
  const snap = deviceDetail?.latest_metrics;
  const primaryDrive = deviceDetail?.physical_drives?.[0];
  const history = (deviceDetail?.history || []).slice(-24).map((h) => ({
    time: new Date(h.recorded_at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    cpu: h.cpu_percent,
    ram: h.ram_percent,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Dashboard"
        subtitle={
          dev
            ? `${dev.name} • ${dev.os_name} • Auto-updating live hardware telemetry`
            : "Unified system health and live hardware specifications"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSampleLocalNow}
              disabled={collectingLocal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 hover:bg-slate-100 dark:hover:bg-navy-800 text-xs font-medium"
            >
              <Activity className="w-3.5 h-3.5 text-navy-600 dark:text-blue-400" />
              <span>{collectingLocal ? "Scanning PC..." : "Sample Local Machine"}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleAutoLocal}
              disabled={collectingLocal}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                autoLocal
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "border border-slate-300 dark:border-navy-700 hover:bg-slate-100 dark:hover:bg-navy-800"
              }`}
            >
              {autoLocal ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoLocal ? "Live Sync: ON" : "Start Live Sync"}</span>
            </button>
            <Link
              to="/onboarding"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy-600 hover:bg-navy-700 text-white text-xs font-medium"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>Add Device</span>
            </Link>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadOverview} />

      {data?.is_empty_installation && (
        <Panel
          title="Welcome to ServerPulse — Empty Installation Onboarding"
          subtitle="Click 'Sample Local Machine' above to detect this PC's real hardware immediately."
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
            <p>
              No telemetry snapshots are stored yet. ServerPulse only displays real hardware readings from your PC
              or remote agents.
            </p>
            <button
              type="button"
              onClick={handleSampleLocalNow}
              className="px-4 py-2 rounded-md bg-navy-600 hover:bg-navy-700 text-white font-medium shrink-0"
            >
              Detect This PC Now
            </button>
          </div>
        </Panel>
      )}

      {/* 4 Clean Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="CPU Usage & Temp"
          value={
            summary.cpu_utilization_percent !== null && summary.cpu_utilization_percent !== undefined
              ? `${summary.cpu_utilization_percent}%${
                  snap?.cpu_temp_celsius !== null && snap?.cpu_temp_celsius !== undefined
                    ? ` • ${snap.cpu_temp_celsius.toFixed(0)}°C`
                    : ""
                }`
              : null
          }
          percent={summary.cpu_utilization_percent}
          status={summary.cpu_utilization_percent >= 85 ? "warning" : "neutral"}
          detail={
            dev?.cpu_model
              ? `${dev.cpu_model}${
                  snap?.cpu_temp_celsius === null || snap?.cpu_temp_celsius === undefined
                    ? " (Run as Admin for CPU °C)"
                    : ""
                }`
              : `${summary.online_devices ?? 0} of ${summary.total_devices ?? 0} hosts online`
          }
        />
        <MetricTile
          label="Memory Usage"
          value={
            summary.ram_utilization_percent !== null && summary.ram_utilization_percent !== undefined
              ? `${summary.ram_utilization_percent}%`
              : null
          }
          percent={summary.ram_utilization_percent}
          status={summary.ram_utilization_percent >= 85 ? "warning" : "neutral"}
          detail={
            snap
              ? `${formatBytes(snap.ram_used_bytes)} / ${formatBytes(snap.ram_total_bytes)}`
              : "Physical RAM allocation"
          }
        />
        <MetricTile
          label="Storage & Disk Health"
          value={
            summary.storage_utilization_percent !== null && summary.storage_utilization_percent !== undefined
              ? `${summary.storage_utilization_percent}%`
              : null
          }
          percent={summary.storage_utilization_percent}
          status={summary.storage_utilization_percent >= 90 ? "critical" : "neutral"}
          detail={
            primaryDrive
              ? `${primaryDrive.smart_status_text || "Healthy"}${
                  primaryDrive.temperature_celsius ? ` • ${primaryDrive.temperature_celsius}°C` : ""
                } • ${primaryDrive.model || primaryDrive.drive_identifier}`
              : "Logical volume & SMART status"
          }
        />
        <MetricTile
          label={snap?.gpu_util_percent !== null && snap?.gpu_util_percent !== undefined ? "GPU & Uptime" : "Fleet & Uptime"}
          value={
            snap?.gpu_util_percent !== null && snap?.gpu_util_percent !== undefined
              ? `${snap.gpu_util_percent.toFixed(0)}%${snap.gpu_temp_celsius ? ` • ${Math.round(snap.gpu_temp_celsius)}°C` : ""}`
              : summary.max_uptime_seconds
              ? formatUptime(summary.max_uptime_seconds)
              : null
          }
          percent={snap?.gpu_util_percent}
          detail={
            dev?.gpu_model
              ? `${dev.gpu_model} • Up ${formatUptime(summary.max_uptime_seconds)}`
              : `${summary.online_devices ?? 0} online • ${summary.open_alerts ?? 0} open alerts`
          }
        />
      </div>

      {/* Auto-Detected PC Hardware Specifications + Live Trend Chart */}
      {dev && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Panel
            title="Detected PC Hardware Specifications"
            subtitle={`Automatically collected from ${dev.hostname}`}
            actions={<StatusBadge status={dev.status} />}
            className="lg:col-span-5"
          >
            <dl className="divide-y divide-slate-100 dark:divide-navy-800 text-xs">
              {[
                ["Processor", dev.cpu_model || "Detecting..."],
                [
                  "Cores / Threads",
                  dev.cpu_cores ? `${dev.cpu_cores} Cores / ${dev.cpu_threads || "?"} Threads` : "—",
                ],
                ["Total RAM", dev.total_ram_bytes ? formatBytes(dev.total_ram_bytes) : "—"],
                [
                  "Graphics (GPU)",
                  dev.gpu_model
                    ? `${dev.gpu_model}${dev.gpu_driver ? ` (v${dev.gpu_driver})` : ""}`
                    : "Integrated / Unavailable",
                ],
                [
                  "Primary Drive",
                  primaryDrive
                    ? `${primaryDrive.model || primaryDrive.drive_identifier} (${formatBytes(
                        primaryDrive.capacity_bytes
                      )})`
                    : "Pending disk probe",
                ],
                ["Operating System", `${dev.os_name} (${dev.os_arch || "x64"})`],
                ["IP Address", dev.ip_address || "—"],
                [
                  "Motherboard / BIOS",
                  [dev.motherboard_vendor, dev.motherboard_model, dev.bios_version]
                    .filter(Boolean)
                    .join(" • ") || "Unavailable",
                ],
                [
                  "CPU / GPU / SSD Temps",
                  `CPU: ${
                    snap?.cpu_temp_celsius !== null && snap?.cpu_temp_celsius !== undefined
                      ? `${snap.cpu_temp_celsius.toFixed(1)}°C`
                      : "Admin req."
                  } • GPU: ${
                    snap?.gpu_temp_celsius !== null && snap?.gpu_temp_celsius !== undefined
                      ? `${snap.gpu_temp_celsius.toFixed(1)}°C`
                      : "N/A"
                  } • SSD: ${
                    primaryDrive?.temperature_celsius !== null && primaryDrive?.temperature_celsius !== undefined
                      ? `${primaryDrive.temperature_celsius}°C`
                      : "N/A"
                  }`,
                ],
                ["Uptime", snap?.uptime_seconds ? formatUptime(snap.uptime_seconds) : "—"],
              ].map(([label, val]) => (
                <div key={label} className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                  <dd className="font-medium text-right text-black dark:text-white tabular-nums truncate">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-navy-800 flex flex-wrap gap-2 text-xs">
              <Link
                to="/hardware"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-navy-600 hover:text-white font-medium"
              >
                <Cpu className="w-3.5 h-3.5" /> Full Hardware
              </Link>
              <Link
                to="/storage"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-navy-600 hover:text-white font-medium"
              >
                <HardDrive className="w-3.5 h-3.5" /> SMART Disk Health
              </Link>
              <Link
                to={`/devices/${dev.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-navy-600 hover:text-white font-medium"
              >
                <Monitor className="w-3.5 h-3.5" /> Device Details
              </Link>
            </div>
          </Panel>

          <Panel
            title="Live CPU & Memory Trend (%)"
            subtitle="Real-time readings stored in SQLite (updates every 5s)"
            className="lg:col-span-7"
          >
            {history.length < 2 ? (
              <EmptyState
                title="Collecting Initial Live Samples..."
                description="Live trend curves appear automatically as soon as 2 heartbeats are recorded."
              />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e3a8a" opacity={0.25} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="cpu"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.2}
                      strokeWidth={2}
                      name="CPU %"
                    />
                    <Area
                      type="monotone"
                      dataKey="ram"
                      stroke="#93c5fd"
                      fill="#93c5fd"
                      fillOpacity={0.12}
                      strokeWidth={2}
                      name="RAM %"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Simplified Fleet & Recent Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title={`Connected Devices (${summary.total_devices ?? 0})`}>
          {!data?.devices?.length ? (
            <EmptyState
              title="No Devices Connected"
              description="Click 'Detect This PC Now' above or enroll a remote server."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-navy-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Host</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">CPU</th>
                    <th className="py-2 px-3 font-medium">RAM</th>
                    <th className="py-2 pl-3 font-medium">Heartbeat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {data.devices.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/50">
                      <td className="py-2.5 pr-3 font-medium">
                        <Link
                          to={`/devices/${d.id}`}
                          className="text-navy-600 dark:text-blue-400 hover:underline"
                        >
                          {d.name}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="py-2.5 px-3">
                        {d.latest_metrics ? `${d.latest_metrics.cpu_percent.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-2.5 px-3">
                        {d.latest_metrics ? `${d.latest_metrics.ram_percent.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-2.5 pl-3 text-slate-500">{formatTimestamp(d.last_heartbeat_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title={`Recent Alerts (${summary.open_alerts ?? 0} Open)`}
          actions={
            <Link to="/alerts" className="text-xs font-medium text-navy-600 dark:text-blue-400 hover:underline">
              View All
            </Link>
          }
        >
          {!data?.recent_alerts?.length ? (
            <EmptyState
              title="All Systems Healthy"
              description="No threshold alerts have been triggered."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800 text-xs">
              {data.recent_alerts.slice(0, 5).map((a) => (
                <li key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-black dark:text-white">{a.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">{a.message}</div>
                  </div>
                  <StatusBadge status={a.severity} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
