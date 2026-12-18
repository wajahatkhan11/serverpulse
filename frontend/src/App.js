import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/DesignSystem";
import { AuthPage } from "./pages/AuthPage";
import { OverviewPage } from "./pages/OverviewPage";
import { DeviceDetailPage, DevicesPage } from "./pages/DevicesPage";
import {
  HardwarePage,
  MemoryPage,
  NetworkPage,
  ProcessesPage,
  StoragePage,
} from "./pages/TelemetryPages";
import { AlertsPage, HistoryPage, SecurityPage } from "./pages/OperationsPages";
import { OnboardingPage, SettingsPage } from "./pages/AdminPages";

export function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-surface-950">
        <LoadingState label="Connecting to ServerPulse API..." />
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/devices/:deviceId" element={<DeviceDetailPage />} />
        <Route path="/hardware" element={<HardwarePage />} />
        <Route path="/memory" element={<MemoryPage />} />
        <Route path="/storage" element={<StoragePage />} />
        <Route path="/network" element={<NetworkPage />} />
        <Route path="/processes" element={<ProcessesPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
