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
    group: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/devices", label: "Devices", icon: Server },
    ],
  },
  {
    group: "Hardware & System",
    items: [
      { to: "/hardware", label: "CPU & GPU", icon: Cpu },
      { to: "/memory", label: "Memory", icon: MemoryStick },
      { to: "/storage", label: "Storage & SMART", icon: HardDrive },
      { to: "/network", label: "Network", icon: Network },
      { to: "/processes", label: "Processes", icon: ListTree },
    ],
  },
  {
    group: "Security & Trends",
    items: [
      { to: "/security", label: "Security Scan", icon: ShieldCheck },
      { to: "/alerts", label: "Alerts", icon: Bell },
      { to: "/history", label: "History", icon: History },
    ],
  },
  {
    group: "Setup",
    items: [
      { to: "/onboarding", label: "Add Device", icon: PlusSquare },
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
    <div className="min-h-screen flex bg-white dark:bg-[#04070e] text-black dark:text-white">
      {/* Sidebar — restrained flat surface with crisp left accent bar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-56 bg-[#f8fafc] dark:bg-[#060b16] border-r border-slate-200 dark:border-[#16233b] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-12 px-4 border-b border-slate-200 dark:border-[#16233b] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-navy-600 dark:text-blue-400" />
            <span className="text-sm font-semibold tracking-tight text-black dark:text-white">
              ServerPulse
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-black dark:hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Main Navigation">
          {NAV_GROUPS.map((section) => (
            <div key={section.group}>
              <div className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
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
                          `flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors border-l-2 ${
                            isActive
                              ? "border-navy-600 bg-navy-600/10 text-navy-700 dark:border-blue-500 dark:bg-navy-800/70 dark:text-white"
                              : "border-transparent text-slate-600 hover:bg-slate-200/60 hover:text-black dark:text-slate-400 dark:hover:bg-[#0e172a] dark:hover:text-white"
                          }`
                        }
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-[#16233b] text-[11px] flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span className="truncate font-medium text-black dark:text-slate-200">
            {user?.username || "Operator"}
          </span>
          <span className="font-mono text-[10px]">v{health?.version || "1.0.0"}</span>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 px-4 lg:px-6 bg-white dark:bg-[#060b16] border-b border-slate-200 dark:border-[#16233b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-navy-800"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <StatusBadge
              status={health ? "healthy" : "offline"}
              label={health ? "Live" : "Offline"}
            />
            {isTauriDesktop && (
              <StatusBadge status="info" label="Desktop" />
            )}
            {devices.length > 0 && (
              <div className="hidden sm:flex items-center gap-2 text-xs min-w-0">
                <label htmlFor="active-device-select" className="text-slate-500 dark:text-slate-400 shrink-0">
                  PC:
                </label>
                <select
                  id="active-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="bg-slate-50 dark:bg-surface-900 border border-slate-300 dark:border-navy-700 text-black dark:text-white rounded-md px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-navy-600 max-w-xs truncate"
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.status}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={syncing}
              title="Refresh telemetry"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 text-xs font-medium text-black dark:text-white hover:bg-slate-100 dark:hover:bg-navy-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>

            {/* Clear Dark / Light Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy-600 hover:bg-navy-700 text-white text-xs font-medium transition-colors"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 text-xs font-medium text-black dark:text-white hover:bg-slate-100 dark:hover:bg-navy-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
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
