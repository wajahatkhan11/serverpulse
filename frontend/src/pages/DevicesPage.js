import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Copy, Plus, Trash2 } from "lucide-react";
import { apiRequest, formatBytes, formatTimestamp, formatUptime } from "../api/client";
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

export function DevicesPage() {
  const { refreshDevices } = useAuth();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [newName, setNewName] = useState("");
  const [newHostname, setNewHostname] = useState("");
  const [newOs, setNewOs] = useState("Windows 11");
  const [createdToken, setCreatedToken] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDevices = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest("/api/v1/devices");
      setDevices(res.devices || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest("/api/v1/devices/register", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          hostname: newHostname.trim(),
          os_name: newOs.trim(),
          mode: "agent",
        }),
      });
      setCreatedToken({ device: res.device, token: res.agent_token });
      setNewName("");
      setNewHostname("");
      setShowRegister(false);
      await Promise.all([loadDevices(), refreshDevices()]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/v1/devices/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await Promise.all([loadDevices(), refreshDevices()]);
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  };

  if (loading) return <LoadingState label="Loading registered device inventory..." />;

  return (
    <div>
      <PageHeader
        title="Device Management"
        subtitle="Registered monitoring hosts, agent heartbeat status, and hardware inventory"
        actions={
          <button
            type="button"
            onClick={() => setShowRegister((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Device</span>
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={loadDevices} />

      {createdToken && (
        <NoticeBanner tone="info">
          <div className="font-semibold">
            Device &ldquo;{createdToken.device.name}&rdquo; registered (ID: {createdToken.device.id}).
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span>One-time Agent Token (store securely):</span>
            <code className="px-2 py-0.5 rounded bg-white dark:bg-surface-850 border border-blue-300 dark:border-blue-800 font-mono">
              {createdToken.token}
            </code>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(createdToken.token)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-400 text-xs font-medium"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        </NoticeBanner>
      )}

      {showRegister && (
        <Panel title="Register Monitoring Target" className="mb-5">
          <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
            <div>
              <label htmlFor="dev-name" className="block font-medium mb-1">
                Display Name
              </label>
              <input
                id="dev-name"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Primary Workstation"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
              />
            </div>
            <div>
              <label htmlFor="dev-host" className="block font-medium mb-1">
                Hostname
              </label>
              <input
                id="dev-host"
                required
                value={newHostname}
                onChange={(e) => setNewHostname(e.target.value)}
                placeholder="WAJAHAT-LAPTOP"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
              />
            </div>
            <div>
              <label htmlFor="dev-os" className="block font-medium mb-1">
                Operating System
              </label>
              <input
                id="dev-os"
                required
                value={newOs}
                onChange={(e) => setNewOs(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium"
              >
                Create & Issue Token
              </button>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title={`Registered Devices (${devices.length})`}>
        {!devices.length ? (
          <EmptyState
            title="No Devices Registered"
            description="Click Register Device above or visit Agent Onboarding to enroll your local machine or remote servers."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 px-3 font-medium">Hostname</th>
                  <th className="py-2 px-3 font-medium">OS</th>
                  <th className="py-2 px-3 font-medium">IP Address</th>
                  <th className="py-2 px-3 font-medium">CPU / RAM</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">Last Heartbeat</th>
                  <th className="py-2 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {devices.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium">
                      <Link to={`/devices/${d.id}`} className="text-blue-600 dark:text-blue-400 hover:underline">
                        {d.name}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{d.hostname}</td>
                    <td className="py-2.5 px-3">{d.os_name}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{d.ip_address || "Pending"}</td>
                    <td className="py-2.5 px-3">
                      {d.cpu_model ? `${d.cpu_cores || "?"}C` : "—"} /{" "}
                      {d.total_ram_bytes ? formatBytes(d.total_ram_bytes) : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{formatTimestamp(d.last_heartbeat_at)}</td>
                    <td className="py-2.5 pl-3 text-right space-x-2">
                      <Link
                        to={`/devices/${d.id}`}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Inspect
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(d)}
                        aria-label={`Delete ${d.name}`}
                        className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Registered Device"
        description={`Permanently delete '${deleteTarget?.name}' (${deleteTarget?.hostname}) and all stored historical metric snapshots and alerts from SQLite?`}
        confirmLabel="Delete Device"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function DeviceDetailPage() {
  const { deviceId } = useParams();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDetail = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest(`/api/v1/devices/${deviceId}`);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) return <LoadingState label="Loading device profile..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadDetail} />;
  if (!detail) return null;

  const { device, latest_metrics: snap } = detail;

  return (
    <div>
      <PageHeader
        title={`${device.name} (${device.hostname})`}
        subtitle={`Device ID: ${device.id} • Registered ${formatTimestamp(device.registered_at)}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={device.status} />
            <Link
              to="/devices"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Devices</span>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <MetricTile
          label="CPU Utilization"
          value={snap ? `${snap.cpu_percent.toFixed(1)}%` : null}
          detail={device.cpu_model || "Awaiting agent hardware report"}
        />
        <MetricTile
          label="RAM Utilization"
          value={snap ? `${snap.ram_percent.toFixed(1)}%` : null}
          detail={device.total_ram_bytes ? `Total: ${formatBytes(device.total_ram_bytes)}` : undefined}
        />
        <MetricTile
          label="Filesystem Usage"
          value={snap && snap.storage_percent !== null ? `${snap.storage_percent.toFixed(1)}%` : null}
        />
        <MetricTile
          label="System Uptime"
          value={snap && snap.uptime_seconds !== null ? formatUptime(snap.uptime_seconds) : null}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="Hardware & OS Identification">
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[
              ["Hostname", device.hostname],
              ["Operating System", `${device.os_name} ${device.os_version || ""}`.trim()],
              ["Architecture", device.os_arch || "Pending heartbeat"],
              ["IP Address", device.ip_address || "Pending heartbeat"],
              ["MAC Address", device.mac_address || "Pending heartbeat"],
              ["CPU Model", device.cpu_model || "Pending heartbeat"],
              [
                "Cores / Threads",
                device.cpu_cores ? `${device.cpu_cores} Cores / ${device.cpu_threads || "?"} Threads` : "Pending heartbeat",
              ],
              ["Total Physical RAM", device.total_ram_bytes ? formatBytes(device.total_ram_bytes) : "Pending heartbeat"],
              ["GPU", device.gpu_model || "Unavailable / Not reported"],
              ["GPU Driver", device.gpu_driver || "Unavailable / Not reported"],
              ["Motherboard", [device.motherboard_vendor, device.motherboard_model].filter(Boolean).join(" ") || "Not reported"],
              ["BIOS", device.bios_version || "Not reported"],
              ["Last Heartbeat", formatTimestamp(device.last_heartbeat_at)],
            ].map(([k, v]) => (
              <div key={k} className="py-2 flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                <dd className="font-medium text-right tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Device Alert History">
          {!detail.alerts?.length ? (
            <EmptyState
              title="No Alerts for This Host"
              description="Threshold violations recorded for this device appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {detail.alerts.map((a) => (
                <li key={a.id} className="py-2 flex justify-between gap-3">
                  <div>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-slate-500">{a.message}</div>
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
