import crypto from "crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import routes from "./routes.js";
import railRoutesApi from "./railRoutesApi.js";
import { attachWebSocket } from "./ws.js";
import { db } from "./db.js";
import { runMigrations } from "./migrations.js";
import { ensureBootstrapAdmin } from "./services/users.js";
import { ensureOrganizationData } from "./services/organizations.js";
import { logRouteStats } from "./services/routeService.js";
import { startAutoDepart } from "./services/autoDepart.js";
import { ensureOperatorLogos } from "./services/operatorLogos.js";
import { ensureTypeIcons } from "./services/typeIcons.js";
import { ensureProductLogos } from "./services/productLogos.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// En producción no se arranca con la contraseña de ejemplo: cualquiera que
// conozca el repositorio podría administrar el panel.
if (process.env.NODE_ENV === "production" && (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === "railboard")) {
  console.error("ADMIN_PASSWORD no definido o con el valor de ejemplo. Define una contraseña propia para producción.");
  process.exit(1);
}

const app = express();

app.set("etag", false);
// Detrás de nginx (Docker) la IP real llega en X-Forwarded-For; sin esto todos
// los clientes compartirían el mismo límite de peticiones. Solo se activa si se
// indica, para que nadie pueda falsear la cabecera cuando no hay proxy.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isFinite(hops) ? hops : process.env.TRUST_PROXY);
}

app.use((req, _res, next) => {
  req.id = crypto.randomUUID();
  next();
});
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

app.use(cors({
  origin: (origin, callback) => {
    const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";
    // Allow exact match or any localhost port in development
    if (!origin || origin === corsOrigin || (process.env.NODE_ENV !== "production" && origin?.startsWith("http://localhost:"))) {
      callback(null, true);
    } else {
      callback(new Error("CORS not allowed"));
    }
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true,
}));

const rateLimitWindowMs = 60 * 1000;
const rateLimitMax = process.env.RATE_LIMIT_MAX ? Number(process.env.RATE_LIMIT_MAX) : (process.env.NODE_ENV === "production" ? 300 : 1000);
/**
 * Lecturas públicas (sin contraseña) que cada pantalla repite en cada refresco
 * (cada 5 s y en cada aviso por WebSocket): configuración, estaciones, lugares,
 * configuración del display, trenes y tipos. Cuentan en el límite amplio de las
 * pantallas, no en el de administración; si no, dos o tres pantallas abiertas
 * agotan las 120 peticiones/min y el panel muestra «Demasiadas peticiones».
 */
const PUBLIC_READS = /^\/(config|stations|stations\/\d+\/config|places|trains|train-types)\/?$/;
const isPublicRead = (req) => req.method === "GET" && PUBLIC_READS.test(req.path);

const generalLimiter = rateLimit({
  windowMs: rateLimitWindowMs,
  // Allow a higher limit during development to avoid hitting the limiter
  max: rateLimitMax,
  skip: isPublicRead,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones. Intenta de nuevo en un minuto." },
});
app.use("/admin", generalLimiter);

// API pública (pantallas): límite amplio, suficiente para muchas pantallas
// sondeando cada pocos segundos, pero corta inundaciones de peticiones.
const apiLimiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: process.env.API_RATE_LIMIT_MAX ? Number(process.env.API_RATE_LIMIT_MAX) : 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones. Intenta de nuevo en un minuto." },
});
app.use("/api", apiLimiter);
// Las lecturas públicas de /admin comparten el límite de las pantallas.
app.use("/admin", (req, res, next) => (isPublicRead(req) ? apiLimiter(req, res, next) : next()));

const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones de escritura. Intenta de nuevo en un minuto." },
});

// En el panel, cambiar estado, retraso o vía es un toque: necesita más margen que el resto de escrituras.
const trainEditLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiados cambios seguidos. Intenta de nuevo en un minuto." },
});
const isTrainEdit = (req) => req.method === "PUT" && /^\/trains\/\d+\/?$/.test(req.path);

app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));
app.use(express.static(path.resolve(__dirname, "../public")));
app.use("/admin", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    // Protección CSRF: un formulario de otra web no puede añadir cabeceras
    // propias sin una petición previa (preflight) que CORS rechaza.
    if (!req.get("X-Requested-With")) {
      return res.status(403).json({ error: "Petición no permitida" });
    }
    return (isTrainEdit(req) ? trainEditLimiter : writeLimiter)(req, res, next);
  }
  next();
});
app.use("/admin", routes);
app.use("/api", railRoutesApi);

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use((err, _req, res, _next) => {
  console.error("Error:", err.message);
  if (err.name === "MulterError" || err.code === "FILE_TYPE_NOT_ALLOWED") {
    return res.status(400).json({ error: err.message });
  }
  res.status(500).json({ error: "Error interno del servidor" });
});

const PORT = process.env.PORT || 4000;
const server = http.createServer(app);
attachWebSocket(server);

// Run database migrations before starting the server
runMigrations(db);
ensureBootstrapAdmin();
ensureOrganizationData();
// Todo operador tiene logo: genera uno propio para los que no lo tengan
const operatorLogosFilled = ensureOperatorLogos();
if (operatorLogosFilled) console.log(`[operators] ${operatorLogosFilled} logo(s) generado(s)`);
// Todo tipo de tren tiene icono pequeño de línea (el que va delante del destino)
const typeIconsFilled = ensureTypeIcons();
if (typeIconsFilled) console.log(`[train-types] ${typeIconsFilled} icono(s) de línea generado(s)`);
// Logo de producto propio para los tipos sin logo (los subidos no se tocan)
const productLogosWritten = ensureProductLogos();
if (productLogosWritten) console.log(`[train-types] ${productLogosWritten} logo(s) de producto generado(s)`);

server.listen(PORT, () => {
  logRouteStats();
  console.log(`RailBoard backend on http://localhost:${PORT}`);
  console.log(`WebSocket on ws://localhost:${PORT}/ws`);
  console.log(`rateLimit max=${rateLimitMax} windowMs=${rateLimitWindowMs}`);
  // Retira automáticamente los trenes cuya hora ya ha pasado (AUTO_DEPART=false para desactivarlo).
  if (process.env.AUTO_DEPART !== "false") {
    startAutoDepart();
    console.log("auto-depart activo");
  }
});
