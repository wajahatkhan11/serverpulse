const DEFAULT_API_URL =
  process.env.REACT_APP_API_BASE_URL !== undefined
    ? process.env.REACT_APP_API_BASE_URL
    : "http://localhost:8000";

function stripTrailingSlashes(value) {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function getApiBaseUrl() {
  if (typeof window !== "undefined") {
    const custom = window.localStorage.getItem("sp_api_base_url");
    if (custom && custom.trim()) {
      return stripTrailingSlashes(custom.trim());
    }
  }
  return stripTrailingSlashes(DEFAULT_API_URL);
}

export function setApiBaseUrl(url) {
  if (typeof window !== "undefined") {
    if (!url || !url.trim()) {
      window.localStorage.removeItem("sp_api_base_url");
    } else {
      window.localStorage.setItem("sp_api_base_url", stripTrailingSlashes(url.trim()));
    }
  }
}

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("sp_access_token");
}

export function setStoredToken(token) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem("sp_access_token", token);
  } else {
    window.localStorage.removeItem("sp_access_token");
  }
}

export async function apiRequest(path, options = {}) {
  const baseUrl = getApiBaseUrl();
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new Error(`Cannot reach ServerPulse backend at ${baseUrl}. Verify the FastAPI service is running.`);
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const detail =
      typeof data === "object" && data !== null && data.detail
        ? typeof data.detail === "string"
          ? data.detail
          : JSON.stringify(data.detail)
        : `HTTP ${response.status}`;
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }
  return data;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return "Unavailable";
  const num = Number(bytes);
  if (num === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(num) / Math.log(1024)), units.length - 1);
  return `${(num / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatRate(bytesPerSec) {
  if (bytesPerSec === null || bytesPerSec === undefined) return "Unavailable";
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatUptime(seconds) {
  if (seconds === null || seconds === undefined) return "Unavailable";
  const total = Math.max(0, Math.floor(Number(seconds)));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${total % 60}s`;
}

export function formatTimestamp(iso) {
  if (!iso) return "Never";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString();
}
