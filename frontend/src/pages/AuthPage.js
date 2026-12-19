import React, { useState } from "react";
import { Activity, Lock, Moon, Server, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiBaseUrl, setApiBaseUrl } from "../api/client";
import { ErrorBanner } from "../components/DesignSystem";

export function AuthPage() {
  const { initialized, backendError, theme, toggleTheme, setupInitialAdmin, login, refreshHealthAndStatus } = useAuth();
  const [username, setUsername] = useState(initialized ? "" : "wajahat");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("Wajahat");
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [showEndpointConfig, setShowEndpointConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (initialized) {
        await login(username.trim(), password);
      } else {
        await setupInitialAdmin(username.trim(), password, fullName.trim() || "Wajahat");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEndpoint = async () => {
    setApiBaseUrl(apiUrl);
    await refreshHealthAndStatus();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] dark:bg-surface-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-surface-900 border border-slate-200 dark:border-navy-800 rounded-lg p-6">
        <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200 dark:border-navy-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-navy-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-black dark:text-white">
                ServerPulse
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                System Health &amp; Hardware Monitor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-navy-600 hover:bg-navy-700 text-white text-xs font-medium"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
        </div>

        {backendError && (
          <ErrorBanner message={backendError} onRetry={refreshHealthAndStatus} />
        )}
        {error && <ErrorBanner message={error} />}

        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-blue-600" />
            {initialized ? "Operator Sign In" : "Initial Administrator Setup"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {initialized
              ? "Authenticate with your ServerPulse account stored in SQLite."
              : "No user accounts exist yet in this installation. Create the primary administrator account to begin."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {!initialized && (
            <div>
              <label
                htmlFor="full-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Display Name
              </label>
              <input
                id="full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="username"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Password {!initialized && "(minimum 8 characters)"}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={initialized ? 1 : 8}
              autoComplete={initialized ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 px-3 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium"
          >
            {submitting
              ? "Authenticating..."
              : initialized
              ? "Sign In to ServerPulse"
              : "Initialize Administrator & Continue"}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowEndpointConfig((prev) => !prev)}
            className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-1.5"
          >
            <Server className="w-3.5 h-3.5" />
            <span>Target Server Endpoint ({getApiBaseUrl()})</span>
          </button>
          {showEndpointConfig && (
            <div className="mt-2.5 flex gap-2">
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="http://localhost:8000"
                className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-850 text-xs"
              />
              <button
                type="button"
                onClick={handleSaveEndpoint}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
