import React from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 mb-6 border-b border-slate-200 dark:border-navy-800">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-black dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, actions, children, className = "" }) {
  return (
    <section
      className={`bg-white dark:bg-surface-900 border border-slate-200 dark:border-navy-800 rounded-lg ${className}`}
    >
      {(title || actions) && (
        <header className="px-5 py-3.5 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-sm font-semibold text-black dark:text-white">{title}</h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function MetricTile({ label, value, detail, status = "neutral", percent = null }) {
  const barColor =
    status === "critical"
      ? "bg-red-600"
      : status === "warning"
      ? "bg-amber-500"
      : "bg-navy-600 dark:bg-blue-500";

  return (
    <div className="bg-white dark:bg-surface-900 border border-slate-200 dark:border-navy-800 rounded-lg px-4 py-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums text-black dark:text-white">
        {value === null || value === undefined ? (
          <span className="text-sm font-normal text-slate-400 dark:text-slate-500">No reading</span>
        ) : (
          value
        )}
      </div>
      {percent !== null && percent !== undefined && !Number.isNaN(Number(percent)) && (
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-navy-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, Number(percent)))}%` }}
          />
        </div>
      )}
      {detail && (
        <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 truncate" title={detail}>
          {detail}
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status, label }) {
  const map = {
    online: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    healthy: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    offline: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-navy-800 dark:text-slate-300 dark:border-navy-700",
    unavailable: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-navy-800 dark:text-slate-400 dark:border-navy-700",
    warning: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    critical: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
    open: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
    info: "bg-blue-50 text-navy-700 border-blue-200 dark:bg-navy-800 dark:text-blue-300 dark:border-navy-700",
  };
  const dotMap = {
    online: "bg-emerald-500",
    healthy: "bg-emerald-500",
    offline: "bg-slate-400",
    unavailable: "bg-slate-400",
    warning: "bg-amber-500",
    critical: "bg-red-500",
    open: "bg-red-500",
    info: "bg-blue-500",
  };
  const key = (status || "unavailable").toLowerCase();
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border ${
        map[key] || map.unavailable
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotMap[key] || dotMap.unavailable}`} />
      {label || status}
    </span>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="py-8 px-4 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-lg">
      <Info className="w-6 h-6 mx-auto text-slate-400 mb-2" />
      <h3 className="text-sm font-medium text-black dark:text-white">{title}</h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto mt-1">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mb-4 p-3.5 rounded-lg border border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200 flex items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50 font-medium"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = "Loading live telemetry..." }) {
  return (
    <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin text-navy-600 dark:text-blue-400" />
      <span>{label}</span>
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-surface-900 border border-slate-200 dark:border-navy-700 rounded-lg p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-black dark:text-white">{title}</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{description}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-navy-700 text-black dark:text-white hover:bg-slate-100 dark:hover:bg-navy-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function NoticeBanner({ tone = "info", children }) {
  const styles =
    tone === "warning"
      ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
      : "border-blue-200 bg-blue-50 text-navy-900 dark:border-navy-700 dark:bg-navy-900/70 dark:text-blue-200";
  return (
    <div className={`mb-4 px-3.5 py-2.5 rounded-lg border text-xs flex items-start gap-2.5 ${styles}`}>
      {tone === "warning" ? (
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
      )}
      <div>{children}</div>
    </div>
  );
}
