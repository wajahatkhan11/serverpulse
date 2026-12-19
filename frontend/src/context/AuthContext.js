import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getApiBaseUrl, getStoredToken, setStoredToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initialized, setInitialized] = useState(true);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState(null);
  const [backendError, setBackendError] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [liveTick, setLiveTick] = useState(0);
  const [theme, setTheme] = useState(() => {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem("sp_theme") || "dark";
    }
    return "dark";
  });

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
      window.localStorage.setItem("sp_theme", theme);
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const refreshHealthAndStatus = useCallback(async () => {
    try {
      const [healthData, authStatus] = await Promise.all([
        apiRequest("/api/v1/health"),
        apiRequest("/api/v1/auth/status"),
      ]);
      setHealth(healthData);
      setInitialized(Boolean(authStatus.initialized));
      setBackendError(null);
      return authStatus;
    } catch (err) {
      setBackendError(err.message);
      setHealth(null);
      return null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!getStoredToken()) return [];
    try {
      const res = await apiRequest("/api/v1/devices");
      const list = res.devices || [];
      setDevices(list);
      setSelectedDeviceId((prev) => {
        if (prev && list.some((d) => d.id === prev)) return prev;
        const firstOnline = list.find((d) => d.status === "online");
        return firstOnline ? firstOnline.id : list.length > 0 ? list[0].id : "";
      });
      return list;
    } catch (_err) {
      return [];
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      setLoading(true);
      await refreshHealthAndStatus();
      const token = getStoredToken();
      if (token) {
        try {
          const profile = await apiRequest("/api/v1/auth/me");
          if (active) {
            setUser(profile.user);
            const list = await refreshDevices();
            if (process.env.NODE_ENV !== "test" && !list.some((d) => d.status === "online")) {
              try {
                await apiRequest("/api/v1/agent/local/auto", {
                  method: "POST",
                  body: JSON.stringify({ enabled: true, interval_seconds: 5 }),
                });
                await refreshDevices();
              } catch (_e) {}
            }
          }
        } catch (_err) {
          setStoredToken(null);
          if (active) setUser(null);
        }
      }
      if (active) setLoading(false);
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, [refreshHealthAndStatus, refreshDevices]);

  useEffect(() => {
    if (!user || typeof window === "undefined" || typeof window.WebSocket === "undefined") {
      return undefined;
    }
    if (process.env.NODE_ENV === "test") {
      return undefined;
    }
    const baseForWs = getApiBaseUrl() || window.location.origin;
    const wsUrl = baseForWs.replace(/^http/i, "ws") + "/ws/live";
    let ws;
    try {
      ws = new window.WebSocket(wsUrl);
      ws.onmessage = () => {
        setLiveTick((prev) => prev + 1);
        refreshDevices();
      };
    } catch (_err) {
      return undefined;
    }
    return () => {
      if (ws && ws.readyState <= 1) {
        try {
          ws.close();
        } catch (_e) {}
      }
    };
  }, [user, refreshDevices]);

  const ensureLocalPcAutoConnected = useCallback(async () => {
    if (process.env.NODE_ENV === "test") return;
    try {
      const list = await refreshDevices();
      const hasOnline = list.some((d) => d.status === "online");
      if (!hasOnline) {
        await apiRequest("/api/v1/agent/local/auto", {
          method: "POST",
          body: JSON.stringify({ enabled: true, interval_seconds: 5 }),
        });
        await refreshDevices();
      }
    } catch (_ignore) {}
  }, [refreshDevices]);

  const setupInitialAdmin = async (username, password, fullName) => {
    const res = await apiRequest("/api/v1/auth/setup", {
      method: "POST",
      body: JSON.stringify({ username, password, full_name: fullName }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    setInitialized(true);
    await refreshHealthAndStatus();
    await ensureLocalPcAutoConnected();
    return res;
  };

  const signup = async (username, password, fullName) => {
    const res = await apiRequest("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password, full_name: fullName }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    setInitialized(true);
    await refreshHealthAndStatus();
    await ensureLocalPcAutoConnected();
    return res;
  };

  const login = async (username, password) => {
    const res = await apiRequest("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    await refreshHealthAndStatus();
    await ensureLocalPcAutoConnected();
    return res;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setDevices([]);
    setSelectedDeviceId("");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        initialized,
        loading,
        health,
        backendError,
        devices,
        selectedDeviceId,
        setSelectedDeviceId,
        liveTick,
        theme,
        toggleTheme,
        setupInitialAdmin,
        signup,
        login,
        logout,
        refreshHealthAndStatus,
        refreshDevices,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
