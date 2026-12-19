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
    <div className="min-h-screen flex bg-[#f4f7fb] dark:bg-surface-950 text-black dark:text-white">
      {/* Sidebar — Deep Dark Blue / Black in Dark mode, Crisp White + Navy in Light mode */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white dark:bg-navy-950 border-r border-slate-200 dark:border-navy-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-14 px-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-navy-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold leading-none tracking-tight text-black dark:text-white">
                ServerPulse
              </div>
              <div className="text-[11px] text-slate-500 dark:text-blue-300/70 mt-0.5">
                System Monitor
              </div>
            </div>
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

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main Navigation">
          {NAV_GROUPS.map((section) => (
            <div key={section.group}>
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-blue-300/60">
                {section.group}
              </div>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors ${
                            isActive
                              ? "bg-navy-600 text-white"
                              : "text-slate-700 hover:bg-slate-100 hover:text-black dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white"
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

        <div className="p-3.5 border-t border-slate-200 dark:border-navy-800 text-xs">
          <div className="flex items-center justify-between">
            <span className="truncate font-semibold text-black dark:text-white">
              {user?.username || "Operator"}
            </span>
            <span className="uppercase text-[10px] font-semibold px-2 py-0.5 rounded bg-navy-600/10 text-navy-700 dark:bg-navy-800 dark:text-blue-300">
              {user?.role || "admin"}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Built by Wajahat • v{health?.version || "1.0.0"}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 px-4 lg:px-6 bg-white dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-3">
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
