import { WebSocketServer } from "ws";

let wss = null;

/** Límite de pantallas/paneles conectados a la vez (evita agotar recursos). */
const MAX_CLIENTS = Number(process.env.WS_MAX_CLIENTS) || 500;

export function attachWebSocket(server) {
  // Canal solo de servidor a pantallas: mensajes de cliente diminutos y
  // cualquier mensaje recibido cierra la conexión (nadie debe enviar nada).
  wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
  wss.on("connection", (ws) => {
    if (wss.clients.size > MAX_CLIENTS) {
      ws.close(1013, "Demasiadas conexiones");
      return;
    }
    ws.on("message", () => ws.terminate());
    ws.on("error", () => ws.terminate());
    ws.send(JSON.stringify({ type: "hello" }));
  });
}

export function broadcast(payload) {
  if (!wss) return;
  const data = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(data);
  }
}
