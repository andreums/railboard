import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Display from "./pages/Display";
import DisplayLed from "./pages/DisplayLed";
import Admin from "./pages/Admin";
import DisplayConfigPage from "./pages/DisplayConfig";
import AdminAuthGate from "./components/admin/AdminAuthGate";
import ResetPassword from "./pages/ResetPassword";
import Landing from "./pages/Landing";
import "./styles/index.css";
import "./styles/board-animations.css";
import "./styles/admin-theme.css";

if ("serviceWorker" in navigator) {
  if ((import.meta as any).env?.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js");
    });
  } else {
    // En desarrollo el service worker serviría CSS/JS antiguos desde caché
    // (las URLs de Vite no llevan hash). Se da de baja y se vacía su caché.
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
    if ("caches" in window) {
      caches.keys().then((keys) => keys.filter((k) => k.startsWith("railboard-")).forEach((k) => caches.delete(k)));
    }
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/display/:stationId" element={<Display />} />
        <Route path="/display-led" element={<DisplayLed />} />
        <Route path="/display-led/:stationId" element={<DisplayLed />} />
        <Route path="/admin" element={<AdminAuthGate><Admin /></AdminAuthGate>} />
        <Route path="/admin/reset" element={<ResetPassword />} />
        <Route path="/admin/displays" element={<AdminAuthGate><DisplayConfigPage /></AdminAuthGate>} />
        <Route path="/admin/displays/:stationId" element={<AdminAuthGate><DisplayConfigPage /></AdminAuthGate>} />
        {/* Páginas antiguas: su contenido vive ahora en /admin */}
        <Route path="/trains" element={<Navigate to={{ pathname: "/admin", hash: "#trains" }} replace />} />
        <Route path="/train-settings" element={<Navigate to={{ pathname: "/admin", hash: "#types" }} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
