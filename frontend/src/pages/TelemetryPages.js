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
import { OctagonX, RefreshCw, Search } from "lucide-react";
import { apiRequest, formatBytes, formatRate, formatUptime } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  ConfirmDialog,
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
  const { selectedDeviceId, liveTick } = useAuth();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(Boolean(selectedDeviceId));
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!selectedDeviceId) {
      setDetail(null);
      setLoading(false);
      return;
    }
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
  }, [load, liveTick]);

  return { selectedDeviceId, detail, loading, error, reload: load };
}

function NoDeviceSelectedState() {
  return (
    <EmptyState
      title="No Target Host Selected"
      description="Click 'Sample Local Machine' on Overview or register an agent via Agent Onboarding to inspect live hardware telemetry."
      action={
        <Link
          to="/"
          className="inline-block px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
        >
          Go to Overview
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
                  : "Admin Req."
              }
              detail={
                snap?.cpu_temp_celsius !== null && snap?.cpu_temp_celsius !== undefined
                  ? "Live OS/WMI CPU thermal sensor"
                  : "Run backend as Administrator or start LibreHardwareMonitor for Windows CPU °C"
              }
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
            <MetricTile
              label="Total RAM"
              value={snap ? formatBytes(snap.ram_total_bytes) : dev.total_ram_bytes ? formatBytes(dev.total_ram_bytes) : null}
            />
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
                    <Area
                      type="monotone"
                      dataKey="ram_percent"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.15}
                      name="RAM %"
                    />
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
          Physical SMART attributes (reallocated sectors, pending sectors, uncorrectable errors, power-on hours, NVMe
          percentage used) require <code className="font-mono">smartctl</code> with Administrator /{" "}
          <code className="font-mono">root</code> raw disk I/O permissions. ServerPulse never invents SMART registers.
        </div>
      </NoticeBanner>

      {!selectedDeviceId ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <Panel title="Logical Filesystem Partitions" subtitle="Mounted volume capacity, used space, and free space">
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

          <Panel
            title="Physical Drives & SMART Telemetry"
            subtitle="CrystalDiskInfo-style physical drive health, endurance %, temperature, and lifetime host reads/writes"
          >
            {!drives.length ? (
              <EmptyState
                title="No Physical Drive Records Stored"
                description="Physical disk inventory and SMART status are reported by the host agent."
              />
            ) : (
              <div className="space-y-5">
                {drives.map((dr) => {
                  const remainingHealth =
                    dr.ssd_percent_used !== null && dr.ssd_percent_used !== undefined
                      ? Math.max(0, Math.min(100, Math.round(100 - Number(dr.ssd_percent_used))))
                      : null;
                  const healthLabel =
                    dr.smart_healthy === false
                      ? "Caution / Failing"
                      : remainingHealth !== null
                      ? `Good — ${remainingHealth}%`
                      : dr.smart_status_text || "Unavailable";
                  const healthTone =
                    dr.smart_healthy === false
                      ? "critical"
                      : remainingHealth !== null && remainingHealth < 30
                      ? "warning"
                      : "healthy";
                  const tempTone =
                    dr.temperature_celsius >= 70
                      ? "critical"
                      : dr.temperature_celsius >= 50
                      ? "warning"
                      : "healthy";

                  return (
                    <div
                      key={dr.drive_identifier}
                      className="rounded-lg border border-slate-200 dark:border-navy-700 bg-slate-50/70 dark:bg-navy-950/70 p-4 space-y-4"
                    >
                      {/* Drive Title Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-navy-800">
                        <div>
                          <div className="text-sm font-semibold text-black dark:text-white">
                            {dr.model || dr.drive_identifier}{" "}
                            <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                              ({formatBytes(dr.capacity_bytes)})
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            Device: {dr.drive_identifier} • Interface: {dr.media_type || "Storage"} • Serial:{" "}
                            {dr.serial_number || "—"} • Source: {dr.source_tool}
                          </div>
                        </div>
                        <StatusBadge
                          status={dr.smart_healthy ? "healthy" : dr.smart_healthy === false ? "critical" : "warning"}
                          label={dr.smart_status_text || "Unavailable"}
                        />
                      </div>

                      {/* CrystalDiskInfo Hero Tiles */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <MetricTile
                          label="Overall Drive Health"
                          value={healthLabel}
                          percent={remainingHealth}
                          status={healthTone}
                          detail={
                            dr.ssd_percent_used !== null && dr.ssd_percent_used !== undefined
                              ? `${dr.ssd_percent_used}% endurance used • SMART ${dr.smart_status_text || "OK"}`
                              : "SMART endurance percentage"
                          }
                        />
                        <MetricTile
                          label="Drive Temperature"
                          value={
                            dr.temperature_celsius !== null && dr.temperature_celsius !== undefined
                              ? `${dr.temperature_celsius} °C`
                              : "Unavailable"
                          }
                          percent={
                            dr.temperature_celsius !== null && dr.temperature_celsius !== undefined
                              ? Math.min(100, Math.round((dr.temperature_celsius / 85) * 100))
                              : null
                          }
                          status={tempTone}
                          detail="NVMe / SATA thermal sensor (safe < 60 °C)"
                        />
                        <MetricTile
                          label="Total Host Reads"
                          value={
                            dr.total_bytes_read !== null && dr.total_bytes_read !== undefined
                              ? formatBytes(dr.total_bytes_read)
                              : "Unavailable"
                          }
                          detail="Lifetime cumulative bytes read"
                        />
                        <MetricTile
                          label="Total Host Writes"
                          value={
                            dr.total_bytes_written !== null && dr.total_bytes_written !== undefined
                              ? formatBytes(dr.total_bytes_written)
                              : "Unavailable"
                          }
                          detail="Lifetime cumulative bytes written"
                        />
                      </div>

                      {/* Detailed SMART Register Table */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs tabular-nums">
                        {[
                          ["Power-On Hours", dr.power_on_hours !== null && dr.power_on_hours !== undefined ? `${Number(dr.power_on_hours).toLocaleString()} hrs` : "Unavailable"],
                          ["SSD Wear Used", dr.ssd_percent_used !== null && dr.ssd_percent_used !== undefined ? `${dr.ssd_percent_used}%` : "Unavailable"],
                          ["Remaining Life", remainingHealth !== null ? `${remainingHealth}%` : "Unavailable"],
                          ["Reallocated Sectors", dr.reallocated_sectors ?? "N/A (NVMe)"],
                          ["Pending Sectors", dr.pending_sectors ?? "N/A (NVMe)"],
                          ["Media / Uncorr. Errors", dr.uncorrectable_errors ?? 0],
                        ].map(([k, v]) => (
                          <div
                            key={k}
                            className="rounded border border-slate-200 dark:border-navy-800 bg-white dark:bg-surface-900 px-3 py-2"
                          >
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{k}</div>
                            <div className="mt-0.5 font-semibold text-black dark:text-white">{v}</div>
                          </div>
                        ))}
                      </div>

                      {dr.permission_note && (
                        <div className="p-2.5 rounded bg-slate-100 dark:bg-surface-850 text-[11px] text-slate-600 dark:text-slate-400">
                          <strong>SMART Permission Note:</strong> {dr.permission_note}
                        </div>
                      )}
                    </div>
                  );
                })}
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
  const [conns, setConns] = useState([]);
  const [permLimited, setPermLimited] = useState(false);

  const loadConnections = useCallback(async () => {
    try {
      const res = await apiRequest("/api/v1/network/connections?limit=60");
      setConns(res.connections || []);
      setPermLimited(Boolean(res.permission_limited));
    } catch (_ignore) {}
  }, []);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  if (loading) return <LoadingState label="Loading network interfaces & throughput..." />;

  const snap = detail?.latest_metrics;
  const nics = detail?.network_interfaces || [];
  const upCount = nics.filter((n) => n.is_up).length;

  return (
    <div>
      <PageHeader
        title="Network Monitoring"
        subtitle="Interface addresses, link connectivity, throughput speeds, and active TCP/UDP sockets"
        actions={
          <button
            type="button"
            onClick={() => {
              reload();
              loadConnections();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Sockets
          </button>
        }
      />
      <ErrorBanner message={error} onRetry={reload} />
      {!selectedDeviceId ? (
        <NoDeviceSelectedState />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile
              label="Connectivity Status"
              value={upCount > 0 ? `${upCount} Active NIC(s)` : "No Active Link"}
              status={upCount > 0 ? "healthy" : "warning"}
            />
            <MetricTile label="Upload Speed" value={snap ? formatRate(snap.net_upload_bps) : null} />
            <MetricTile label="Download Speed" value={snap ? formatRate(snap.net_download_bps) : null} />
            <MetricTile
              label="Total Traffic (TX / RX)"
              value={snap ? `${formatBytes(snap.net_bytes_sent)} / ${formatBytes(snap.net_bytes_recv)}` : null}
            />
          </div>

          <Panel title={`Network Interfaces (${nics.length})`}>
            {!nics.length ? (
              <EmptyState
                title="No Network Interfaces Reported Yet"
                description="Interface telemetry populates once the host agent sends a heartbeat."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Interface</th>
                      <th className="py-2 px-3 font-medium">State</th>
                      <th className="py-2 px-3 font-medium">IPv4 / IPv6</th>
                      <th className="py-2 px-3 font-medium">MAC Address</th>
                      <th className="py-2 px-3 font-medium">Speed</th>
                      <th className="py-2 px-3 font-medium">Rates (Up / Down)</th>
                      <th className="py-2 pl-3 font-medium">Total TX / RX</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {nics.map((nic) => (
                      <tr key={nic.interface_name}>
                        <td className="py-2 pr-3 font-medium">{nic.interface_name}</td>
                        <td className="py-2 px-3">
                          <StatusBadge status={nic.is_up ? "online" : "offline"} label={nic.is_up ? "UP" : "DOWN"} />
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {nic.ipv4_address || nic.ipv6_address || "—"}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">{nic.mac_address || "—"}</td>
                        <td className="py-2 px-3">{nic.speed_mbps ? `${nic.speed_mbps} Mbps` : "—"}</td>
                        <td className="py-2 px-3">
                          {formatRate(nic.upload_bps)} / {formatRate(nic.download_bps)}
                        </td>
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

          <Panel
            title={`Active Local Socket Connections (${conns.length})`}
            subtitle={
              permLimited
                ? "Some elevated system PIDs are marked restricted under non-admin privileges"
                : "Live INET TCP/UDP sockets queried from host OS"
            }
          >
            {!conns.length ? (
              <EmptyState title="No Active Sockets Returned" description="No active INET sockets available." />
            ) : (
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Proto</th>
                      <th className="py-2 px-3 font-medium">Local Endpoint</th>
                      <th className="py-2 px-3 font-medium">Remote Endpoint</th>
                      <th className="py-2 px-3 font-medium">State</th>
                      <th className="py-2 pl-3 font-medium">PID / Process</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {conns.map((c, i) => (
                      <tr key={`${c.local_address}-${c.remote_address}-${i}`}>
                        <td className="py-1.5 pr-3 font-mono">{c.protocol}</td>
                        <td className="py-1.5 px-3 font-mono text-[11px]">{c.local_address}</td>
                        <td className="py-1.5 px-3 font-mono text-[11px]">{c.remote_address}</td>
                        <td className="py-1.5 px-3">{c.status}</td>
                        <td className="py-1.5 pl-3 font-mono text-[11px]">
                          {c.pid ? `${c.pid} (${c.process_name || "—"})` : "—"}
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
  const [data, setData] = useState({ processes: [], services: [] });
  const [sortBy, setSortBy] = useState("memory");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [killTarget, setKillTarget] = useState(null);

  const loadProcesses = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest(`/api/v1/processes?limit=100&sort_by=${sortBy}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    loadProcesses();
  }, [loadProcesses]);

  const handleConfirmTerminate = async () => {
    if (!killTarget) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest(`/api/v1/processes/${killTarget.pid}/terminate`, {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      setNotice(`Terminated process '${res.name}' (PID ${res.pid}).`);
      setKillTarget(null);
      await loadProcesses();
    } catch (err) {
      setError(err.message);
      setKillTarget(null);
    }
  };

  if (loading) return <LoadingState label="Inspecting running OS processes and services..." />;

  const filtered = (data.processes || []).filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      String(p.pid).includes(query.trim())
  );

  return (
    <div>
      <PageHeader
        title="Process & Service Monitoring"
        subtitle="Live OS processes, CPU/RAM consumption, available services, and confirmed process termination"
        actions={
          <div className="flex items-center gap-2 text-xs">
            <select
              aria-label="Sort processes by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
            >
              <option value="memory">Sort by Memory (RSS)</option>
              <option value="cpu">Sort by CPU %</option>
            </select>
            <button
              type="button"
              onClick={loadProcesses}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadProcesses} />
      {notice && <NoticeBanner tone="info">{notice}</NoticeBanner>}

      <div className="space-y-5">
        <Panel
          title={`Running Processes (${filtered.length})`}
          actions={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name or PID..."
                className="pl-8 pr-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 text-xs"
              />
            </div>
          }
        >
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">PID</th>
                  <th className="py-2 px-3 font-medium">Process Name</th>
                  <th className="py-2 px-3 font-medium">User</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">CPU %</th>
                  <th className="py-2 px-3 font-medium">RAM (RSS)</th>
                  <th className="py-2 pl-3 font-medium text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => (
                  <tr key={p.pid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-1.5 pr-3 font-mono">{p.pid}</td>
                    <td className="py-1.5 px-3 font-medium">{p.name}</td>
                    <td className="py-1.5 px-3 text-slate-500 truncate max-w-[160px]">{p.username}</td>
                    <td className="py-1.5 px-3">
                      <StatusBadge status={p.status === "running" ? "online" : "offline"} label={p.status} />
                    </td>
                    <td className="py-1.5 px-3">{p.cpu_percent.toFixed(1)}%</td>
                    <td className="py-1.5 px-3">
                      {formatBytes(p.memory_rss_bytes)} ({p.memory_percent}%)
                    </td>
                    <td className="py-1.5 pl-3 text-right">
                      {p.protected ? (
                        <span className="text-[11px] text-slate-400">Protected</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setKillTarget(p)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <OctagonX className="w-3 h-3" /> Terminate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={`Available System Services (${data.services?.length || 0})`}>
          {!data.services?.length ? (
            <EmptyState title="No OS Services Listed" description="Service enumeration unavailable on this platform." />
          ) : (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Service Name</th>
                    <th className="py-2 px-3 font-medium">Display Name</th>
                    <th className="py-2 px-3 font-medium">State</th>
                    <th className="py-2 pl-3 font-medium">Startup Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.services.map((s) => (
                    <tr key={s.name}>
                      <td className="py-1.5 pr-3 font-mono text-[11px]">{s.name}</td>
                      <td className="py-1.5 px-3">{s.display_name}</td>
                      <td className="py-1.5 px-3">
                        <StatusBadge
                          status={s.status === "running" || s.status === "running" ? "online" : "offline"}
                          label={s.status}
                        />
                      </td>
                      <td className="py-1.5 pl-3 text-slate-500">{s.start_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <ConfirmDialog
        open={Boolean(killTarget)}
        title={`Terminate Process ${killTarget?.name} (PID ${killTarget?.pid})?`}
        description="Terminating an active operating system process may cause unsaved data loss in that application. Confirm only if you intend to stop this process."
        confirmLabel="Terminate Process"
        onConfirm={handleConfirmTerminate}
        onCancel={() => setKillTarget(null)}
      />
    </div>
  );
}
