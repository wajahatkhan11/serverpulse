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
import { apiRequest, formatBytes, formatRate, formatTimestamp, formatUptime } from "../api/client";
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

function useActiveDeviceDetail() {
  const { selectedDeviceId } = useAuth();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(Boolean(selectedDeviceId));
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!selectedDeviceId) {
      setDetail(null);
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

  return { selectedDeviceId, detail, loading, error, reload: load };
}

function NoDeviceSelectedState() {
  return (
    <EmptyState
      title="No Target Host Selected"
      description="Register a host and run the ServerPulse local monitoring agent to inspect live hardware telemetry."
      action={
        <Link
          to="/onboarding"
          className="inline-block px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
        >
          Enroll Host Agent
        </Link>
      }
    />
  );
}

export function HardwarePage() {
  const { selectedDeviceId, detail, loading, error, reload } = useActiveDeviceDetail();
  if (loading) return <LoadingState label="Loading CPU, GPU, and hardware telemetry..." />;

  const dev = detail?.device;
  const snap = detail?.latest_metrics;

  return (
    <div>
      <PageHeader
        title="CPU, GPU & Hardware Telemetry"
        subtitle={dev ? `Host: ${dev.name} (${dev.hostname})` : "Processor, motherboard, BIOS, and GPU sensors"}
      />
      <ErrorBanner message={error} onRetry={reload} />
      {!selectedDeviceId || !dev ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile
              label="CPU Utilization"
              value={snap ? `${snap.cpu_percent.toFixed(1)}%` : null}
              detail={dev.cpu_model || "CPU model pending heartbeat"}
            />
            <MetricTile
              label="CPU Frequency"
              value={snap?.cpu_freq_mhz ? `${Math.round(snap.cpu_freq_mhz)} MHz` : null}
              detail={dev.cpu_cores ? `${dev.cpu_cores} cores / ${dev.cpu_threads || "?"} threads` : undefined}
            />
            <MetricTile
              label="CPU Temperature"
              value={
                snap?.cpu_temp_celsius !== null && snap?.cpu_temp_celsius !== undefined
                  ? `${snap.cpu_temp_celsius.toFixed(1)} °C`
                  : "Unavailable"
              }
              detail="Reported only when OS/driver exposes genuine thermal sensor"
            />
            <MetricTile
              label="Host Uptime"
              value={snap?.uptime_seconds ? formatUptime(snap.uptime_seconds) : null}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title="Motherboard, BIOS & OS Profile">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {[
                  ["CPU Model", dev.cpu_model || "Pending agent report"],
                  ["Physical Cores / Threads", dev.cpu_cores ? `${dev.cpu_cores} / ${dev.cpu_threads || "—"}` : "Pending"],
                  ["Motherboard Vendor", dev.motherboard_vendor || "Unavailable"],
                  ["Motherboard Model", dev.motherboard_model || "Unavailable"],
                  ["BIOS Version", dev.bios_version || "Unavailable"],
                  ["Operating System", `${dev.os_name} ${dev.os_version || ""}`.trim()],
                  ["Architecture", dev.os_arch || "Pending"],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium tabular-nums text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </Panel>

            <Panel title="GPU Telemetry (NVIDIA NVML / SMI)" subtitle="Explicitly displays Unavailable when unsupported">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {[
                  ["GPU Model", dev.gpu_model || "Unavailable"],
                  ["Driver Version", dev.gpu_driver || "Unavailable"],
                  [
                    "GPU Utilization",
                    snap?.gpu_util_percent !== null && snap?.gpu_util_percent !== undefined
                      ? `${snap.gpu_util_percent.toFixed(1)}%`
                      : "Unavailable",
                  ],
                  [
                    "GPU VRAM Usage",
                    snap?.gpu_mem_used_mb !== null && snap?.gpu_mem_used_mb !== undefined
                      ? `${Math.round(snap.gpu_mem_used_mb)} MiB / ${Math.round(snap.gpu_mem_total_mb || 0)} MiB`
                      : "Unavailable",
                  ],
                  [
                    "GPU Temperature",
                    snap?.gpu_temp_celsius !== null && snap?.gpu_temp_celsius !== undefined
                      ? `${snap.gpu_temp_celsius.toFixed(1)} °C`
                      : "Unavailable",
                  ],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-medium tabular-nums text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

export function MemoryPage() {
  const { selectedDeviceId, detail, loading, error, reload } = useActiveDeviceDetail();
  if (loading) return <LoadingState label="Loading physical memory telemetry..." />;

  const dev = detail?.device;
  const snap = detail?.latest_metrics;
  const history = (detail?.history || []).map((h) => ({
    time: new Date(h.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    ram_percent: h.ram_percent,
  }));

  return (
    <div>
      <PageHeader
        title="Memory Monitoring"
        subtitle={dev ? `Host: ${dev.name} (${dev.hostname})` : "Physical RAM utilization and allocation history"}
      />
      <ErrorBanner message={error} onRetry={reload} />
      {!selectedDeviceId || !dev ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile label="Total RAM" value={snap ? formatBytes(snap.ram_total_bytes) : dev.total_ram_bytes ? formatBytes(dev.total_ram_bytes) : null} />
            <MetricTile label="Used RAM" value={snap ? formatBytes(snap.ram_used_bytes) : null} />
            <MetricTile label="Available RAM" value={snap ? formatBytes(snap.ram_available_bytes) : null} />
            <MetricTile label="RAM Utilization" value={snap ? `${snap.ram_percent.toFixed(1)}%` : null} />
          </div>

          <Panel title="Memory Utilization History (%)" subtitle="Real readings persisted in SQLite metric_snapshots">
            {!history.length ? (
              <EmptyState
                title="No Stored Memory Readings Yet"
                description="Start the local monitoring agent to begin recording time-series memory snapshots."
              />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <Tooltip />
                    <Area type="monotone" dataKey="ram_percent" stroke="#2563eb" fill="#2563eb" fillOpacity={0.15} name="RAM %" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

export function StoragePage() {
  const { health } = useAuth();
  const { selectedDeviceId, detail, loading, error, reload } = useActiveDeviceDetail();
  if (loading) return <LoadingState label="Loading filesystem & SMART storage diagnostics..." />;

  const smartStatus = health?.integrations?.smartctl;
  const partitions = detail?.storage_partitions || [];
  const drives = detail?.physical_drives || [];

  return (
    <div>
      <PageHeader
        title="Storage Health & Filesystem Diagnostics"
        subtitle="Strict separation between logical OS filesystem capacity and physical drive SMART health"
      />
      <ErrorBanner message={error} onRetry={reload} />

      <NoticeBanner tone={smartStatus?.available ? "info" : "warning"}>
        <div className="font-semibold">
          Smartmontools (<code className="font-mono">smartctl</code>) Status:{" "}
          {smartStatus?.available ? `Detected (${smartStatus.binary})` : "Not Installed on Server Host"}
        </div>
        <div className="mt-0.5">
          Physical SMART attributes (reallocated sectors, power-on hours, NVMe wear percentage) require{" "}
          <code className="font-mono">smartctl</code> running with Administrator / <code className="font-mono">root</code>{" "}
          raw disk I/O privileges. ServerPulse never invents SMART registers when unavailable.
        </div>
      </NoticeBanner>

      {!selectedDeviceId ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <Panel title="Logical Filesystem Partitions" subtitle="Mounted volume capacity and free space">
            {!partitions.length ? (
              <EmptyState
                title="No Filesystem Partitions Reported Yet"
                description="Logical volume capacity appears once the host agent submits a storage heartbeat."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Mount</th>
                      <th className="py-2 px-3 font-medium">Device</th>
                      <th className="py-2 px-3 font-medium">FS Type</th>
                      <th className="py-2 px-3 font-medium">Capacity</th>
                      <th className="py-2 px-3 font-medium">Used</th>
                      <th className="py-2 px-3 font-medium">Available</th>
                      <th className="py-2 pl-3 font-medium">Usage %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {partitions.map((p) => (
                      <tr key={p.mountpoint}>
                        <td className="py-2 pr-3 font-mono font-medium">{p.mountpoint}</td>
                        <td className="py-2 px-3 font-mono">{p.device_path}</td>
                        <td className="py-2 px-3">{p.fstype || "—"}</td>
                        <td className="py-2 px-3">{formatBytes(p.total_bytes)}</td>
                        <td className="py-2 px-3">{formatBytes(p.used_bytes)}</td>
                        <td className="py-2 px-3">{formatBytes(p.free_bytes)}</td>
                        <td className="py-2 pl-3 font-medium">{p.percent_used.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Physical Drives & SMART Telemetry" subtitle="Hardware health, thermal sensors, and endurance counters">
            {!drives.length ? (
              <EmptyState
                title="No Physical Drive Records Stored"
                description="Physical disk inventory and SMART status are reported by the host agent."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Drive</th>
                      <th className="py-2 px-3 font-medium">Model / Media</th>
                      <th className="py-2 px-3 font-medium">Capacity</th>
                      <th className="py-2 px-3 font-medium">Health</th>
                      <th className="py-2 px-3 font-medium">Temp</th>
                      <th className="py-2 px-3 font-medium">Power-On Hrs</th>
                      <th className="py-2 px-3 font-medium">SSD Used %</th>
                      <th className="py-2 pl-3 font-medium">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {drives.map((dr) => (
                      <tr key={dr.drive_identifier}>
                        <td className="py-2 pr-3 font-mono">{dr.drive_identifier}</td>
                        <td className="py-2 px-3">
                          {dr.model || "Unknown"} ({dr.media_type || "—"})
                        </td>
                        <td className="py-2 px-3">{formatBytes(dr.capacity_bytes)}</td>
                        <td className="py-2 px-3">
                          <StatusBadge
                            status={dr.smart_healthy ? "healthy" : dr.smart_status_text ? "warning" : "unavailable"}
                            label={dr.smart_status_text || "Unavailable"}
                          />
                        </td>
                        <td className="py-2 px-3">
                          {dr.temperature_celsius !== null && dr.temperature_celsius !== undefined
                            ? `${dr.temperature_celsius} °C`
                            : "Unavailable"}
                        </td>
                        <td className="py-2 px-3">{dr.power_on_hours ?? "Unavailable"}</td>
                        <td className="py-2 px-3">
                          {dr.ssd_percent_used !== null && dr.ssd_percent_used !== undefined
                            ? `${dr.ssd_percent_used}%`
                            : "Unavailable"}
                        </td>
                        <td className="py-2 pl-3 font-mono text-[11px]">{dr.source_tool}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

export function NetworkPage() {
  const { selectedDeviceId, detail, loading, error, reload } = useActiveDeviceDetail();
  if (loading) return <LoadingState label="Loading network interfaces & throughput..." />;

  const snap = detail?.latest_metrics;
  const nics = detail?.network_interfaces || [];

  return (
    <div>
      <PageHeader
        title="Network Monitoring"
        subtitle="Interface addresses, link states, throughput rates, and active socket counts"
      />
      <ErrorBanner message={error} onRetry={reload} />
      {!selectedDeviceId ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile label="Upload Rate" value={snap ? formatRate(snap.net_upload_bps) : null} />
            <MetricTile label="Download Rate" value={snap ? formatRate(snap.net_download_bps) : null} />
            <MetricTile label="Total Sent / Recv" value={snap ? `${formatBytes(snap.net_bytes_sent)} / ${formatBytes(snap.net_bytes_recv)}` : null} />
            <MetricTile label="Active Connections" value={snap?.active_connections ?? null} />
          </div>

          <Panel title="Network Interfaces">
            {!nics.length ? (
              <EmptyState
                title="No Network Interfaces Reported Yet"
                description="Interface telemetry will populate once the host agent sends its heartbeat."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Interface</th>
                      <th className="py-2 px-3 font-medium">State</th>
                      <th className="py-2 px-3 font-medium">IPv4</th>
                      <th className="py-2 px-3 font-medium">MAC</th>
                      <th className="py-2 px-3 font-medium">Link Speed</th>
                      <th className="py-2 pl-3 font-medium">Total Traffic (TX / RX)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {nics.map((nic) => (
                      <tr key={nic.interface_name}>
                        <td className="py-2 pr-3 font-medium">{nic.interface_name}</td>
                        <td className="py-2 px-3">
                          <StatusBadge status={nic.is_up ? "online" : "offline"} label={nic.is_up ? "UP" : "DOWN"} />
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">{nic.ipv4_address || "—"}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{nic.mac_address || "—"}</td>
                        <td className="py-2 px-3">{nic.speed_mbps ? `${nic.speed_mbps} Mbps` : "—"}</td>
                        <td className="py-2 pl-3">
                          {formatBytes(nic.bytes_sent)} / {formatBytes(nic.bytes_recv)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

export function ProcessesPage() {
  const { selectedDeviceId, detail, loading } = useActiveDeviceDetail();
  if (loading) return <LoadingState label="Loading process monitor..." />;

  return (
    <div>
      <PageHeader
        title="Process & Service Monitoring"
        subtitle="Running OS processes, CPU/memory consumption, and controlled termination with confirmation"
      />
      {!selectedDeviceId ? (
        <NoDeviceSelectedState />
      ) : (
        <Panel
          title={`Process Inventory (${detail?.device?.hostname || "Target Host"})`}
          subtitle={`Last heartbeat: ${formatTimestamp(detail?.device?.last_heartbeat_at)}`}
        >
          <EmptyState
            title="Awaiting Live Agent Process Snapshot"
            description="Live process tables and confirmed termination controls stream directly from the active monitoring agent (implemented in Milestone 2 & 3)."
          />
        </Panel>
      )}
    </div>
  );
}
