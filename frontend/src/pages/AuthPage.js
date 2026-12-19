import React, { useEffect, useState } from "react";
import { Activity, Lock, Moon, Server, Sun, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiBaseUrl, setApiBaseUrl } from "../api/client";
import { ErrorBanner } from "../components/DesignSystem";

export function AuthPage() {
  const {
    initialized,
    backendError,
    theme,
    toggleTheme,
    setupInitialAdmin,
    signup,
    login,
    refreshHealthAndStatus,
  } = useAuth();
  const [mode, setMode] = useState(initialized ? "signin" : "setup");
  const [username, setUsername] = useState(initialized ? "" : "wajahat");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("Wajahat");
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [showEndpointConfig, setShowEndpointConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!initialized) {
      setMode("setup");
    } else if (mode === "setup") {
      setMode("signin");
    }
  }, [initialized, mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "setup") {
        await setupInitialAdmin(username.trim(), password, fullName.trim() || "Wajahat");
      } else if (mode === "signup") {
        await signup(username.trim(), password, fullName.trim() || username.trim());
      } else {
        await login(username.trim(), password);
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

  const isCreatingAccount = mode === "setup" || mode === "signup";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] dark:bg-surface-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-surface-900 border border-slate-200 dark:border-navy-800 rounded-lg p-6">
        <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200 dark:border-navy-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-navy-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-black dark:text-white">ServerPulse</h1>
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

        {initialized && (
          <div className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-md bg-slate-100 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`py-1.5 rounded font-medium transition-colors ${
                mode === "signin"
                  ? "bg-navy-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`py-1.5 rounded font-medium transition-colors ${
                mode === "signup"
                  ? "bg-navy-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white"
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {backendError && <ErrorBanner message={backendError} onRetry={refreshHealthAndStatus} />}
        {error && <ErrorBanner message={error} />}

        <div className="mb-4">
          <h2 className="text-sm font-semibold text-black dark:text-white flex items-center gap-1.5">
            {isCreatingAccount ? (
              <UserPlus className="w-4 h-4 text-navy-600 dark:text-blue-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-navy-600 dark:text-blue-400" />
            )}
            {mode === "setup"
              ? "Initial Administrator Setup"
              : mode === "signup"
              ? "Create ServerPulse Account"
              : "Operator Sign In"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {mode === "setup"
              ? "Create the primary administrator account. Your PC's hardware and sensors will be detected automatically."
              : mode === "signup"
              ? "Register a new account in SQLite. Your logged-in PC specs and live telemetry load automatically."
              : "Sign in to view your PC's live CPU, GPU, RAM, storage, and temperature telemetry."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isCreatingAccount && (
            <div>
              <label
                htmlFor="full-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Full Name
              </label>
              <input
                id="full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Wajahat"
                className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 bg-white dark:bg-surface-850 text-black dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-navy-600"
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
              className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 bg-white dark:bg-surface-850 text-black dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-navy-600"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Password {isCreatingAccount && "(minimum 8 characters)"}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={isCreatingAccount ? 8 : 1}
              autoComplete={isCreatingAccount ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-navy-700 bg-white dark:bg-surface-850 text-black dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-navy-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 px-3 rounded-md bg-navy-600 hover:bg-navy-700 disabled:opacity-50 text-white text-xs font-medium"
          >
            {submitting
              ? "Authenticating..."
              : mode === "setup"
              ? "Initialize Administrator & Continue"
              : mode === "signup"
              ? "Create Account & Detect PC"
              : "Sign In to ServerPulse"}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-navy-800">
          <button
            type="button"
            onClick={() => setShowEndpointConfig((prev) => !prev)}
            className="text-xs text-slate-500 hover:text-black dark:text-slate-400 dark:hover:text-white flex items-center gap-1.5"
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
                placeholder="http://127.0.0.1:8005"
                className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-navy-700 bg-white dark:bg-surface-850 text-xs"
              />
              <button
                type="button"
                onClick={handleSaveEndpoint}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-navy-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-navy-800"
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
