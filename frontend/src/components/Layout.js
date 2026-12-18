import React, { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Activity,
  Bell,
  Cpu,
  HardDrive,
  History,
  LayoutDashboard,
  ListTree,
  LogOut,
  MemoryStick,
  Menu,
  Moon,
  Network,
  PlusSquare,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { StatusBadge } from "./DesignSystem";

const NAV_GROUPS = [
  {
    group: "Core",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/devices", label: "Devices", icon: Server },
    ],
  },
  {
    group: "System Telemetry",
    items: [
      { to: "/hardware", label: "CPU & Hardware", icon: Cpu },
      { to: "/memory", label: "Memory", icon: MemoryStick },
      { to: "/storage", label: "Storage Health", icon: HardDrive },
      { to: "/network", label: "Network", icon: Network },
      { to: "/processes", label: "Processes", icon: ListTree },
    ],
  },
  {
    group: "Security & Insights",
    items: [
      { to: "/security", label: "Security Scanning", icon: ShieldCheck },
      { to: "/alerts", label: "Alerts", icon: Bell },
      { to: "/history", label: "Historical Monitoring", icon: History },
    ],
  },
  {
    group: "Platform",
    items: [
      { to: "/onboarding", label: "Agent Onboarding", icon: PlusSquare },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function Layout() {
  const {
    user,
    health,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    theme,
    toggleTheme,
    logout,
    refreshHealthAndStatus,
    refreshDevices,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const isTauriDesktop =
    typeof window !== "undefined" &&
    Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);

  const handleManualRefresh = async () => {
    setSyncing(true);
    await Promise.all([refreshHealthAndStatus(), refreshDevices()]);
    setSyncing(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-surface-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white dark:bg-surface-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-blue-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold leading-none tracking-tight">ServerPulse</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Infrastructure Monitor
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4" aria-label="Main Navigation">
          {NAV_GROUPS.map((section) => (
            <div key={section.group}>
              <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {section.group}
              </div>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                            isActive
                              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
              {user?.username || "Operator"}
            </span>
            <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
              {user?.role || "admin"}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            Built by Wajahat • v{health?.version || "1.0.0"}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 px-4 lg:px-6 bg-white dark:bg-surface-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <StatusBadge
              status={health ? "healthy" : "offline"}
              label={health ? `API Healthy (${health.operating_mode})` : "API Unreachable"}
            />
            {isTauriDesktop && (
              <StatusBadge status="info" label="Tauri Desktop Shell" />
            )}
            {devices.length > 0 && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <label htmlFor="active-device-select" className="text-slate-500 dark:text-slate-400">
                  Target Host:
                </label>
                <select
                  id="active-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="bg-slate-50 dark:bg-surface-850 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-600"
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.hostname}) — {d.status}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={syncing}
              title="Refresh telemetry"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              aria-label="Toggle color theme"
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
