import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Display from "./pages/Display";
import Admin from "./pages/Admin";
import DisplayConfigPage from "./pages/DisplayConfig";
import "./styles/index.css";
import "./styles/board-animations.css";
import "./styles/admin-theme.css";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Display />} />
        <Route path="/display/:stationId" element={<Display />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/displays" element={<DisplayConfigPage />} />
        <Route path="/admin/displays/:stationId" element={<DisplayConfigPage />} />
        {/* Páginas antiguas: su contenido vive ahora en /admin */}
        <Route path="/trains" element={<Navigate to={{ pathname: "/admin", hash: "#trains" }} replace />} />
        <Route path="/train-settings" element={<Navigate to={{ pathname: "/admin", hash: "#types" }} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
