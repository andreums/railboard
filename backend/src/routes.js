import { Router } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { nextTrainNumber } from "./services/trainNumbers.js";
import { ensureOperatorLogos, writeOperatorLogo } from "./services/operatorLogos.js";
import { ensureTypeIcons, writeTypeIcon, routeForType } from "./services/typeIcons.js";
import { ensureProductLogos, writeProductLogo } from "./services/productLogos.js";
import { typeNameForRoute } from "./services/typeNames.js";
import { pickScheduledOffset } from "./services/scheduleOffsets.js";
import { pickDirection, pickPlatform, routeWeights, weightedIndex } from "./services/trainVariety.js";
import { routesGeo } from "./services/routeGeo.js";
import {
  authenticateBasic, clearCredentialCache, createUser, deleteUser, findUserRowByName,
  getUser, listUsers, countActiveAdmins, updateUser, validateUserInput,
} from "./services/users.js";
import { stationCatalog, findCatalogStation } from "./services/stationCatalog.js";
import { listOfflineVoices, synthesize, TtsError } from "./services/offlineTts.js";
import { importLogoPackage, exportLogoPackage, LIMITS as LOGO_IMPORT_LIMITS } from "./services/logoImport.js";
import { pickObservation } from "./services/observations.js";
import { fileTypeFromBuffer } from "file-type";
import fs from "fs/promises";
import {
  db,
  getConfig, setConfig,
  listTrains, createTrain, updateTrain, deleteTrain, getTrain,
  addMinutes,
  operators, trainTypes, places, stations, trainIcons, countStations,
  getStationDisplayConfig, setStationDisplayConfig, listStationDisplayConfigs,
  services, serviceStops, serviceEvents,
} from "./db.js";
import SEED_FIXTURES from "./fixtures/seedTrains.js";
import { broadcast } from "./ws.js";
import { getAllRoutes, getAvailableRegions, reloadRoutesDataset } from "./services/routeService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Autenticación del panel: usuario + contraseña (Basic) contra la tabla users.
// Sin diálogo nativo del navegador: el panel muestra su propio formulario.
function authenticate(req, res, next) {
  const user = authenticateBasic(req.headers.authorization);
  if (!user) return res.status(401).json({ error: "Credenciales no válidas" });
  req.user = user;
  next();
}

// Un «viewer» puede leer el panel pero no modificar nada.
function authorizeWrite(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Tu usuario solo tiene acceso de lectura." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Solo un administrador puede hacer esto." });
  next();
}

const adminAuth = [authenticate, authorizeWrite];
const adminOnly = [authenticate, requireAdmin];

const storage = multer.diskStorage({
  destination: path.resolve(__dirname, "../uploads"),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

// SVG no se admite en subidas: puede contener scripts y se serviría desde el mismo origen.
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const ALLOWED_AUDIO_TYPES = new Set(["audio/ogg", "audio/opus", "audio/mpeg"]);
const VALID_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];
const VALID_AUDIO_EXTENSIONS = [".ogg", ".opus", ".mp3"];

/**
 * URL de imagen/audio enviada en el cuerpo: solo archivos propios (/uploads/…)
 * o direcciones http(s). Devuelve undefined si no se envió (no cambia nada),
 * null si viene vacía o con un esquema no permitido (javascript:, data:…).
 */
function safeAssetUrl(value) {
  if (value === undefined) return undefined;
  const v = String(value ?? "").trim();
  if (!v) return null;
  if (/^\/uploads\/[\w.-]+$/.test(v)) return v;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(v)) return v;
  return null;
}

function basicFileFilter(allowedMimes, allowedExts, errorMessage) {
  return (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      const err = new Error(errorMessage);
      err.code = "FILE_TYPE_NOT_ALLOWED";
      cb(err, false);
    }
  };
}

async function validateFileType(filePath, allowedTypes) {
  try {
    const buffer = await fs.readFile(filePath, { flag: "r" });
    const type = await fileTypeFromBuffer(buffer);
    // El contenido real debe coincidir con la extensión guardada (p. ej. un PNG
    // llamado .gif se serviría con un tipo distinto del real).
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const sameExt = type && (ext === type.ext || (["jpg", "jpeg"].includes(ext) && ["jpg", "jpeg"].includes(type.ext)) || (ext === "opus" && type.ext === "ogg"));
    if (!type || !allowedTypes.has(type.mime) || !sameExt) {
      await fs.unlink(filePath).catch(() => {});
      return false;
    }
    return true;
  } catch {
    await fs.unlink(filePath).catch(() => {});
    return false;
  }
}

function contentTypeValidator(allowedTypes, errorMessage) {
  return async (req, _res, next) => {
    const fileList = req.file ? [req.file] : [];
    if (req.files) {
      if (Array.isArray(req.files)) {
        fileList.push(...req.files);
      } else {
        for (const key of Object.keys(req.files)) {
          fileList.push(...req.files[key]);
        }
      }
    }
    if (fileList.length === 0) return next();
    for (const f of fileList) {
      const valid = await validateFileType(f.path, allowedTypes);
      if (!valid) {
        const err = new Error(errorMessage);
        err.code = "FILE_TYPE_NOT_ALLOWED";
        return next(err);
      }
    }
    next();
  };
}

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: basicFileFilter(
    ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"],
    [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"],
    "Tipo de archivo no permitido. Solo imágenes (PNG, JPG, GIF, WebP, SVG)."
  ),
});

const uploadAudio = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: basicFileFilter(
    ["audio/ogg", "audio/opus", "audio/mpeg"],
    [".ogg", ".opus", ".mp3"],
    "Tipo de archivo no permitido. Solo OGG / Opus / MP3."
  ),
});

const validateImageContent = contentTypeValidator(ALLOWED_IMAGE_TYPES, "El contenido del archivo no coincide con una imagen válida.");
const validateAudioContent = contentTypeValidator(ALLOWED_AUDIO_TYPES, "El contenido del archivo no coincide con un formato de audio válido.");

const r = Router();
const ping = () => broadcast({ type: "update", at: Date.now() });

// RODALIA_ROUTES moved to ./fixtures/routes.js

function ensureLearnedRailData() {
  const railRoutes = getAllRoutes();
  // Operadores base y los que aparecen en el dataset (p. ej. "Renfe Histórico")
  const routeOperators = railRoutes
    .map((r) => String(r.operator || "").trim())
    .filter((name) => name && !name.includes("/") && !/ficticio/i.test(name));
  const baseOperators = [...new Set(["Renfe", "Iryo", "Ouigo", "SNCF", ...routeOperators])];
  const knownOperators = new Set(operators.list().map((o) => o.name));
  for (const opName of baseOperators) {
    if (!knownOperators.has(opName)) {
      operators.create({ name: opName });
      knownOperators.add(opName);
    }
  }

  ensureOperatorLogos();

  const existingTypes = trainTypes.list();
  const knownTypes = existingTypes.map((t) => t.code);
  for (const route of railRoutes) {
    const code = routeTypeCode(route);
    if (!knownTypes.includes(code)) {
      trainTypes.create({ code, name: typeNameForRoute(route), color: route.color });
      knownTypes.push(code);
      continue;
    }
    // Tipos aprendidos antes con el nombre del recorrido: pasan al del servicio.
    // Un nombre puesto a mano (distinto del de la ruta) no se toca.
    const existing = existingTypes.find((t) => t.code === code);
    const serviceName = typeNameForRoute(route);
    if (existing && existing.name === route.name && serviceName !== route.name) {
      trainTypes.update(existing.id, { name: serviceName });
    }
  }
  ensureTypeIcons();
  ensureProductLogos();

  const knownPlaces = new Set(places.list().map((p) => p.name));
  for (const route of railRoutes) {
    for (const station of route.stations) {
      if (!knownPlaces.has(station)) {
        places.create({ name: station });
        knownPlaces.add(station);
      }
    }
  }
}

const normalizeStation = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/estacio/g, "estacion")
    .replace(/valencia[-\s]*estacio(n)? del nord/g, "valencia nord")
    .replace(/valencia estacion del nord/g, "valencia nord")
    .replace(/barcelona[-\s]*sants/g, "barcelona sants")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const stationIndex = (stations, name) => {
  const target = normalizeStation(name);
  return stations.findIndex((station) => normalizeStation(station) === target);
};

const isTruthy = (value) => value === true || value === 1 || value === "1" || value === "true";

const normalizeChoiceBounds = (minRaw, maxRaw) => {
  const min = String(minRaw ?? "").trim();
  const max = String(maxRaw ?? "").trim();
  if (!min && !max) return [];
  if (min && max && /^\d+$/.test(min) && /^\d+$/.test(max)) {
    const start = Number(min);
    const end = Number(max);
    const [lo, hi] = start <= end ? [start, end] : [end, start];
    const width = Math.max(min.length, max.length);
    return Array.from({ length: hi - lo + 1 }, (_, idx) => String(lo + idx).padStart(width, "0"));
  }
  if (min && max && min.length === 1 && max.length === 1) {
    const start = min.toUpperCase().charCodeAt(0);
    const end = max.toUpperCase().charCodeAt(0);
    const [lo, hi] = start <= end ? [start, end] : [end, start];
    return Array.from({ length: hi - lo + 1 }, (_, idx) => String.fromCharCode(lo + idx));
  }
  return [min || max].filter(Boolean);
};

const choiceFromConfig = (config, key, fallback = []) => {
  const min = config?.[`${key}Min`];
  const max = config?.[`${key}Max`];
  const allowEmpty = isTruthy(config?.[`${key}AllowEmpty`]);
  const choices = normalizeChoiceBounds(min, max);
  if (choices.length === 0) return allowEmpty ? [""] : [...fallback];
  return allowEmpty ? ["", ...choices] : choices;
};

const getRouteRegion = (route) => {
  const haystack = normalizeStation(`${route.network} ${route.name}`);
  if (haystack.includes("valencia")) return "Comunitat Valenciana";
  if (haystack.includes("catalunya") || haystack.includes("cataluna")) return "Catalunya";
  if (haystack.includes("madrid")) return "Comunidad de Madrid";
  if (haystack.includes("murcia") || haystack.includes("alicante")) return "Región de Murcia / Alicante";
  if (haystack.includes("sevilla")) return "Andalucía (Sevilla)";
  if (haystack.includes("san sebastian")) return "País Vasco (San Sebastián)";
  if (haystack.includes("zaragoza")) return "Aragón";
  if (haystack.includes("cantabria")) return "Cantabria";
  if (haystack.includes("asturias")) return "Asturias";
  if (haystack.includes("bilbao")) return "País Vasco (Bilbao)";
  if (haystack.includes("galicia") || haystack.includes("ferrol")) return "Galicia";
  return route.network;
};

/** Código de tipo de tren de una ruta: `typeCode` si existe (ramales que comparten tipo), si no su `code`. */
const routeTypeCode = (route) => route?.typeCode || route?.code;

function orderedIntermediateStops(stations, fromIndex, toIndex) {
  if (fromIndex === toIndex) return [];
  const step = fromIndex < toIndex ? 1 : -1;
  const stops = [];
  for (let i = fromIndex + step; i !== toIndex; i += step) {
    stops.push(stations[i]);
  }
  return stops;
}

const minutesFromHHMM = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const clockBaseFromConfig = (config) => {
  if (config?.clockMode !== "fake") return new Date();
  const [h = 12, m = 0, s = 0] = String(config.clockFakeTime || "12:00:00")
    .split(":")
    .map((part) => Number(part));
  const d = new Date();
  d.setHours(Number.isFinite(h) ? h : 12, Number.isFinite(m) ? m : 0, Number.isFinite(s) ? s : 0, 0);
  return d;
};

const hhmmFromOffsetAt = (baseDate, offsetMin) => {
  const d = new Date(baseDate.getTime() + offsetMin * 60_000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const minutesUntilHHMM = (hhmm, baseDate = new Date()) => {
  let diff = minutesFromHHMM(hhmm) - (baseDate.getHours() * 60 + baseDate.getMinutes());
  if (diff < -12 * 60) diff += 24 * 60;
  if (diff > 12 * 60) diff -= 24 * 60;
  return diff;
};

const SUPPORTED_LANGUAGES = new Set(["es", "ca", "en", "fr", "eu", "gl"]);

const normalizeLanguage = (value) => {
  const lang = String(value || "").toLowerCase().trim();
  return SUPPORTED_LANGUAGES.has(lang) ? lang : "es";
};

const normalizeLanguageList = (value, fallbackLanguage = "es") => {
  const rawList = Array.isArray(value)
    ? value
    : typeof value === "string" && value.trim().startsWith("[")
      ? (() => {
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed : [value];
        } catch {
          return [value];
        }
      })()
      : typeof value === "string" && value.includes(",")
        ? value.split(",")
        : value != null
          ? [value]
          : [];

  const unique = [];
  for (const item of rawList) {
    const lang = normalizeLanguage(item);
    if (!unique.includes(lang)) unique.push(lang);
  }
  if (!unique.length) unique.push(normalizeLanguage(fallbackLanguage));
  return unique;
};

const pickDisplayLanguage = (config) => {
  const languages = normalizeLanguageList(config?.languages, config?.language || "es");
  return languages[Math.floor(Math.random() * languages.length)] || "es";
};

const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ----- auth -----
/** Comprueba credenciales del panel (lo usa el formulario de acceso). */
r.get("/auth/check", adminAuth, (req, res) => res.json({ ok: true, user: req.user }));

// ----- usuarios del panel (solo administradores) -----
r.get("/users", adminOnly, (_req, res) => res.json(listUsers()));

r.post("/users", adminOnly, (req, res) => {
  const { username, password, role = "viewer" } = req.body ?? {};
  const error = validateUserInput({ username, password, role });
  if (error) return res.status(400).json({ error });
  if (findUserRowByName(username)) return res.status(409).json({ error: "Ya existe un usuario con ese nombre." });
  const user = createUser({ username, password, role });
  clearCredentialCache();
  res.status(201).json(user);
});

r.patch("/users/:id", adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const current = getUser(id);
  if (!current) return res.status(404).json({ error: "Usuario no encontrado." });
  const { role, active, password } = req.body ?? {};
  const error = validateUserInput({ password, role }, { requirePassword: false });
  if (error) return res.status(400).json({ error });
  if (active !== undefined && typeof active !== "boolean") return res.status(400).json({ error: "active debe ser booleano." });

  const losesAdmin = current.role === "admin" && current.active
    && ((role !== undefined && role !== "admin") || active === false);
  if (id === req.user.id && losesAdmin) {
    return res.status(409).json({ error: "No puedes quitarte a ti mismo el rol de administrador ni desactivarte." });
  }
  if (losesAdmin && countActiveAdmins(id) === 0) {
    return res.status(409).json({ error: "Debe quedar al menos un administrador activo." });
  }
  const user = updateUser(id, { role, active, password });
  clearCredentialCache();
  res.json(user);
});

r.delete("/users/:id", adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const current = getUser(id);
  if (!current) return res.status(404).json({ error: "Usuario no encontrado." });
  if (id === req.user.id) return res.status(409).json({ error: "No puedes eliminar tu propio usuario." });
  if (current.role === "admin" && current.active && countActiveAdmins(id) === 0) {
    return res.status(409).json({ error: "Debe quedar al menos un administrador activo." });
  }
  deleteUser(id);
  clearCredentialCache();
  res.status(204).end();
});

// ----- config -----
r.get("/config", (_req, res) => res.json(getConfig()));
/**
 * Saneado de parches de configuración: claves con nombre válido, número y
 * tamaño acotados, y URL de logo restringida (ver safeAssetUrl).
 */
function sanitizeConfigPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const entries = Object.entries(body);
  if (entries.length > 200) return null;
  const out = {};
  for (const [key, value] of entries) {
    if (!/^[A-Za-z_][\w-]{0,63}$/.test(key)) return null;
    const size = typeof value === "string" ? value.length : JSON.stringify(value ?? "").length;
    if (size > 50_000) return null;
    out[key] = value;
  }
  if ("logo_url" in out) out.logo_url = safeAssetUrl(out.logo_url) ?? "";
  return out;
}

r.put("/config", adminAuth, (req, res) => {
  const patch = sanitizeConfigPatch(req.body || {});
  if (!patch) return res.status(400).json({ error: "Configuración no válida" });
  setConfig(patch);
  ping();
  res.json(getConfig());
});

// ----- display configs -----
r.get("/displays", adminAuth, (_req, res) => {
  res.json(
    listStationDisplayConfigs().map(({ station, config }) => ({
      station,
      config,
      trains: listTrains(station.id),
    }))
  );
});

r.get("/stations/:id/config", (req, res) => {
  const config = getStationDisplayConfig(Number(req.params.id));
  if (!config) return res.status(404).json({ error: "Station not found" });
  res.json(config);
});

r.put("/stations/:id/config", adminAuth, (req, res) => {
  const patch = sanitizeConfigPatch(req.body || {});
  if (!patch) return res.status(400).json({ error: "Configuración no válida" });
  const config = setStationDisplayConfig(Number(req.params.id), patch);
  if (!config) return res.status(404).json({ error: "Station not found" });
  ping();
  res.json(config);
});

// ----- trains -----
r.get("/trains", (req, res) => {
  const stationId = req.query.station_id != null ? Number(req.query.station_id) : null;
  res.json(listTrains(stationId));
});

r.delete("/trains", adminAuth, (req, res) => {
  if (req.headers["x-confirm"] !== "yes") {
    return res.status(400).json({ error: 'Requiere header X-Confirm: yes para borrar todos los trenes.' });
  }
  const stationId = req.query.station_id != null ? Number(req.query.station_id) : null;
  if (stationId != null && Number.isFinite(stationId)) {
    db.prepare("DELETE FROM trains WHERE station_id = ?").run(stationId);
  } else {
    db.exec("DELETE FROM trains");
  }
  ping();
  res.status(204).end();
});

const reorderTrains = db.transaction((ids) => {
  const stmt = db.prepare("UPDATE trains SET sort_order = ? WHERE id = ?");
  ids.forEach((id, idx) => stmt.run(idx, id));
});

r.put("/trains/reorder", adminAuth, (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || ids.length > 5000 || !ids.every((id) => Number.isInteger(Number(id)))) {
    return res.status(400).json({ error: "Lista de trenes no válida" });
  }
  reorderTrains(ids.map(Number));
  ping();
  res.json(listTrains());
});

r.post("/trains", adminAuth, upload.single("custom_icon"), validateImageContent, (req, res) => {
  const body = req.body;
  body.custom_icon_url = req.file ? `/uploads/${req.file.filename}` : safeAssetUrl(body.custom_icon_url);
  const t = createTrain(body);
  ping();
  res.status(201).json(t);
});
r.put("/trains/:id", adminAuth, upload.single("custom_icon"), validateImageContent, (req, res) => {
  const body = req.body;
  if (req.file) {
    body.custom_icon_url = `/uploads/${req.file.filename}`;
  } else if ("custom_icon_url" in body) {
    body.custom_icon_url = safeAssetUrl(body.custom_icon_url);
  }
  const t = updateTrain(Number(req.params.id), body);
  if (!t) return res.status(404).end();
  ping();
  res.json(t);
});
r.patch("/trains/:id/status", adminAuth, (req, res) => {
  const t = updateTrain(Number(req.params.id), { status: req.body.status });
  if (!t) return res.status(404).end();
  ping();
  res.json(t);
});
r.patch("/trains/:id/delay", adminAuth, (req, res) => {
  const cur = getTrain(Number(req.params.id));
  if (!cur) return res.status(404).end();
  const minutes = Number(req.body.minutes || 0);
  const t = updateTrain(cur.id, {
    expected_time: addMinutes(cur.expected_time, minutes),
    status: minutes > 0 ? "Delayed" : cur.status,
  });
  ping();
  res.json(t);
});
r.patch("/trains/:id/platform", adminAuth, (req, res) => {
  const t = updateTrain(Number(req.params.id), {
    platform: req.body.platform,
    sector: req.body.sector,
  });
  if (!t) return res.status(404).end();
  ping();
  res.json(t);
});
r.delete("/trains/:id", adminAuth, (req, res) => {
  deleteTrain(Number(req.params.id));
  ping();
  res.status(204).end();
});

// ----- operators -----
r.get("/operators", (_req, res) => res.json(operators.list()));
r.post("/operators", adminAuth, upload.single("logo"), validateImageContent, (req, res) => {
  const logo_url = req.file ? `/uploads/${req.file.filename}` : writeOperatorLogo(req.body.name);
  operators.create({ name: req.body.name, logo_url });
  ping();
  res.status(201).json(operators.list());
});
r.put("/operators/:id", adminAuth, upload.single("logo"), validateImageContent, (req, res) => {
  const id = Number(req.params.id);
  const logo_url = req.file ? `/uploads/${req.file.filename}` : safeAssetUrl(req.body.logo_url);
  operators.update(id, { name: req.body.name, logo_url });
  ping();
  res.json(operators.list());
});
r.delete("/operators/:id", adminAuth, (req, res) => {
  operators.remove(Number(req.params.id));
  ping();
  res.status(204).end();
});
r.post("/operators/:id/pre-announce", adminAuth, uploadAudio.single("file"), validateAudioContent, (req, res) => {
  const id = Number(req.params.id);
  const url = req.file ? `/uploads/${req.file.filename}` : null;
  operators.update(id, { pre_announce_ogg: url });
  ping();
  res.json(operators.list());
});
r.delete("/operators/:id/pre-announce", adminAuth, (req, res) => {
  operators.update(Number(req.params.id), { pre_announce_ogg: null });
  ping();
  res.status(204).end();
});

// ----- routes (Rodalia, etc) -----
r.get("/routes", (_req, res) => res.json(getAllRoutes()));
// Voces sin conexión (Piper). Públicas: el display las usa para la megafonía.
r.get("/tts/voices", (_req, res) => res.json(listOfflineVoices()));
r.get("/tts/speak", async (req, res) => {
  try {
    const file = await synthesize(String(req.query.voice || ""), String(req.query.text || ""));
    res.set("Cache-Control", "public, max-age=86400");
    res.type("audio/wav").sendFile(file);
  } catch (err) {
    const status = err instanceof TtsError ? err.status : 500;
    res.status(status).json({ error: err.message || "Error de síntesis" });
  }
});
// Trazado de las rutas para el mapa (coordenadas de cada parada).
r.get("/routes/geo", (_req, res) => res.json(routesGeo(getAllRoutes())));
r.get("/regions", (_req, res) => res.json(getAvailableRegions()));
r.get("/routes/export", adminAuth, (_req, res) => {
  const routes = getAllRoutes();
  res.setHeader("Content-Disposition", 'attachment; filename="railboard_routes.json"');
  res.type("application/json").send(JSON.stringify(routes, null, 2));
});
r.post("/routes/reload", adminAuth, (_req, res) => res.json(reloadRoutesDataset()));

// ----- train icons (library) -----
r.get("/train-icons", (_req, res) => res.json(trainIcons.list()));
r.post("/train-icons", adminAuth, upload.single("icon"), validateImageContent, (req, res) => {
  const icon_url = req.file ? `/uploads/${req.file.filename}` : null;
  if (!icon_url || !req.body.name) return res.status(400).json({ error: "name and icon required" });
  trainIcons.create({ name: req.body.name, icon_url });
  ping();
  res.status(201).json(trainIcons.list());
});
r.put("/train-icons/:id", adminAuth, upload.single("icon"), validateImageContent, (req, res) => {
  const id = Number(req.params.id);
  const icon_url = req.file ? `/uploads/${req.file.filename}` : req.body.icon_url;
  trainIcons.update(id, { name: req.body.name, icon_url });
  ping();
  res.json(trainIcons.list());
});
r.delete("/train-icons/:id", adminAuth, (req, res) => {
  trainIcons.remove(Number(req.params.id));
  ping();
  res.status(204).end();
});

// ----- train types -----
// ----- importación de logos (.zip) -----
// Se procesa en memoria (nunca se escriben las rutas del zip) y con límites de tamaño.
const uploadZip = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LOGO_IMPORT_LIMITS.zipBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ok = path.extname(file.originalname).toLowerCase() === ".zip";
    if (ok) return cb(null, true);
    const err = new Error("Sube un archivo .zip");
    err.code = "FILE_TYPE_NOT_ALLOWED";
    cb(err, false);
  },
});
/** Exporta los logos actuales en un .zip compatible con el importador. */
r.get("/logos/export", adminAuth, (_req, res) => {
  const { buffer, counts } = exportLogoPackage();
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="railboard-logos.zip"');
  res.setHeader("X-Logo-Counts", JSON.stringify(counts));
  res.send(buffer);
});

r.post("/logos/import", adminAuth, uploadZip.single("package"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Falta el archivo .zip" });
  try {
    const report = await importLogoPackage(req.file.buffer);
    ping();
    res.json(report);
  } catch (err) {
    res.status(400).json({ error: err.message || "No se pudo importar el paquete" });
  }
});

r.get("/train-types", (_req, res) => res.json(trainTypes.list()));

const uploadFields = upload.fields([
  { name: "logo", maxCount: 1 },
  { name: "destination_icon", maxCount: 1 },
]);

r.post("/train-types", adminAuth, uploadFields, validateImageContent, (req, res) => {
  const logo_url = req.files?.logo?.[0] ? `/uploads/${req.files.logo[0].filename}` : null;
  const destination_icon_url = req.files?.destination_icon?.[0] ? `/uploads/${req.files.destination_icon[0].filename}` : null;
  const code = String(req.body.code || "").trim();
  const existing = trainTypes.list().find((t) => t.code === code);
  let statusCode = 201;

  if (existing) {
    statusCode = 200;
    trainTypes.update(existing.id, {
      code,
      name: req.body.name,
      color: req.body.color,
      logo_url: logo_url ?? existing.logo_url,
      destination_icon_url: destination_icon_url ?? existing.destination_icon_url,
    });
  } else {
    trainTypes.create({
      code,
      name: req.body.name,
      color: req.body.color,
      logo_url,
      destination_icon_url,
    });
  }
  ensureTypeIcons();
  ensureProductLogos();
  ping();
  res.status(statusCode).json(trainTypes.list());
});
r.put("/train-types/:id", adminAuth, uploadFields, validateImageContent, (req, res) => {
  const id = Number(req.params.id);
  const logo_url = req.files?.logo?.[0] ? `/uploads/${req.files.logo[0].filename}` : safeAssetUrl(req.body.logo_url);
  const destination_icon_url = req.files?.destination_icon?.[0] ? `/uploads/${req.files.destination_icon[0].filename}` : safeAssetUrl(req.body.destination_icon_url);
  trainTypes.update(id, {
    code: req.body.code,
    name: req.body.name,
    color: req.body.color,
    logo_url,
    destination_icon_url,
  });
  ping();
  res.json(trainTypes.list());
});
r.delete("/train-types/:id", adminAuth, (req, res) => {
  trainTypes.remove(Number(req.params.id));
  ping();
  res.status(204).end();
});
r.post("/train-types/:id/pre-announce", adminAuth, uploadAudio.single("file"), validateAudioContent, (req, res) => {
  const id = Number(req.params.id);
  const url = req.file ? `/uploads/${req.file.filename}` : null;
  trainTypes.update(id, { pre_announce_ogg: url });
  ping();
  res.json(trainTypes.list());
});
// Logos de un tipo: "product" (junto al número) o "line" (delante del destino).
// Quitar guarda "" para que el arranque no lo vuelva a generar; restaurar
// escribe de nuevo el logo generado por RailBoard (estilo y color de su línea).
const TYPE_LOGO_FIELD = { product: "logo_url", line: "destination_icon_url" };
r.delete("/train-types/:id/logo/:kind", adminAuth, (req, res) => {
  const field = TYPE_LOGO_FIELD[req.params.kind];
  const type = trainTypes.list().find((t) => t.id === Number(req.params.id));
  if (!field) return res.status(400).json({ error: "Tipo de logo no válido (product o line)" });
  if (!type) return res.status(404).json({ error: "Tipo de tren no encontrado" });
  trainTypes.update(type.id, { [field]: "" });
  ping();
  res.json(trainTypes.list());
});
r.post("/train-types/:id/logo/:kind/restore", adminAuth, (req, res) => {
  const field = TYPE_LOGO_FIELD[req.params.kind];
  const type = trainTypes.list().find((t) => t.id === Number(req.params.id));
  if (!field) return res.status(400).json({ error: "Tipo de logo no válido (product o line)" });
  if (!type) return res.status(404).json({ error: "Tipo de tren no encontrado" });
  const url = req.params.kind === "line"
    ? writeTypeIcon(type)
    : writeProductLogo(type, routeForType(type, getAllRoutes()));
  trainTypes.update(type.id, { [field]: url });
  ping();
  res.json(trainTypes.list());
});
r.delete("/train-types/:id/pre-announce", adminAuth, (req, res) => {
  trainTypes.update(Number(req.params.id), { pre_announce_ogg: null });
  ping();
  res.status(204).end();
});

// ----- places -----
r.get("/places", (_req, res) => res.json(places.list()));
r.post("/places", adminAuth, upload.single("logo"), validateImageContent, (req, res) => {
  const logo_url = req.file ? `/uploads/${req.file.filename}` : null;
  places.create({ name: req.body.name, logo_url });
  ping();
  res.status(201).json(places.list());
});
r.put("/places/:id", adminAuth, upload.single("logo"), validateImageContent, (req, res) => {
  const id = Number(req.params.id);
  const logo_url = req.file ? `/uploads/${req.file.filename}` : safeAssetUrl(req.body.logo_url);
  places.update(id, { name: req.body.name, logo_url });
  ping();
  res.json(places.list());
});
r.delete("/places/:id", adminAuth, (req, res) => {
  places.remove(Number(req.params.id));
  ping();
  res.status(204).end();
});

// ----- stations -----
r.get("/stations", (_req, res) => res.json(stations.list()));
// Catálogo de Renfe para elegir al crear un display (no crea nada).
r.get("/stations/catalog", adminAuth, (_req, res) => {
  res.json(stationCatalog().map(({ code, name, province, cercanias }) => ({ code, name, province, cercanias })));
});
r.post("/stations", adminAuth, (req, res) => {
  // Si el nombre es una estación del catálogo, se guardan su código y coordenadas.
  const body = req.body || {};
  const match = findCatalogStation({ code: body.code, name: body.name });
  const s = stations.create(match ? { ...body, code: match.code, lat: match.lat, lon: match.lon } : body);
  ping();
  res.status(201).json(stations.list());
});
r.put("/stations/:id", adminAuth, (req, res) => {
  const s = stations.update(Number(req.params.id), req.body);
  if (!s) return res.status(404).end();
  ping();
  res.json(stations.list());
});
r.delete("/stations/:id", adminAuth, (req, res) => {
  if (countStations() <= 1) {
    return res.status(400).json({ error: "Debe existir al menos un display." });
  }
  stations.remove(Number(req.params.id));
  ping();
  res.status(204).end();
});
r.post("/stations/:id/pre-announce", adminAuth, uploadAudio.single("file"), validateAudioContent, (req, res) => {
  const id = Number(req.params.id);
  const url = req.file ? `/uploads/${req.file.filename}` : null;
  stations.update(id, { pre_announce_ogg: url });
  ping();
  res.json(stations.list());
});
r.delete("/stations/:id/pre-announce", adminAuth, (req, res) => {
  stations.update(Number(req.params.id), { pre_announce_ogg: null });
  ping();
  res.status(204).end();
});

// ----- export trains -----
r.get("/trains/export", adminAuth, (req, res) => {
  const stationId = req.query.station_id != null ? Number(req.query.station_id) : null;
  const trains = listTrains(Number.isFinite(stationId) ? stationId : undefined);
  const filename = Number.isFinite(stationId)
    ? `railboard_trains_station_${stationId}.json`
    : "railboard_trains.json";
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.type("application/json").send(JSON.stringify(trains, null, 2));
});

// ----- seed (load demo trains) -----
r.post("/seed-trains", adminAuth, (_req, res) => {
  db.exec("DELETE FROM trains");

  const opList = operators.list().map((o) => o.name);
  if (!opList.includes("Renfe")) operators.create({ name: "Renfe" });
  if (!opList.includes("Avlo")) operators.create({ name: "Avlo" });
  if (!opList.includes("Iryo")) operators.create({ name: "Iryo" });
  if (!opList.includes("Ouigo")) operators.create({ name: "Ouigo" });

  const typeList = trainTypes.list().map((t) => t.code);
  if (!typeList.includes("AVE")) trainTypes.create({ code: "AVE", name: "Alta Velocidad", color: "#7c1d2e" });
  if (!typeList.includes("AVLO")) trainTypes.create({ code: "AVLO", name: "Avlo", color: "#5b1fb8" });
  if (!typeList.includes("ALVIA")) trainTypes.create({ code: "ALVIA", name: "Alvia", color: "#1f6fb2" });
  if (!typeList.includes("IC")) trainTypes.create({ code: "IC", name: "Intercity", color: "#2b6e3f" });
  if (!typeList.includes("MD")) trainTypes.create({ code: "MD", name: "Media Distancia", color: "#b25a1f" });
  if (!typeList.includes("C")) trainTypes.create({ code: "C", name: "Cercanías", color: "#c2185b" });

  const opId = (name) => operators.list().find((o) => o.name === name)?.id;
  const typeId = (code) => trainTypes.list().find((t) => t.code === code)?.id;

  const now = new Date();
  const hhmm = (offsetMin) => {
    const d = new Date(now.getTime() + offsetMin * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  for (const f of SEED_FIXTURES) {
    const sched = hhmm(f.min);
    const expected = f.delay ? hhmm(f.min + f.delay) : sched;
    createTrain({
      number: f.number,
      operator_id: opId(f.op),
      train_type_id: typeId(f.type),
      origin: "Madrid Puerta de Atocha",
      destination: f.destination,
      stops: f.stops,
      scheduled_time: sched,
      expected_time: expected,
      platform: f.platform,
      sector: f.sector,
      status: f.status,
    });
  }

  ping();
  res.json(listTrains());
});

// ----- generate random train -----
r.post("/generate-random-train", adminAuth, (req, res) => {
  ensureLearnedRailData();
  const railRoutes = getAllRoutes();

  const opList = operators.list();
  const typeList = trainTypes.list();
  const placeList = places.list();
  if (railRoutes.length === 0) {
    return res.status(400).json({ error: "No routes available from backend data" });
  }

  if (opList.length === 0 || typeList.length === 0 || placeList.length === 0) {
    return res.status(400).json({ error: "Need at least one operator, train type, and place" });
  }

  const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const profileForType = (typeCode) => {
    if (/^(C(-\d+)?|R\d+[A-Z]?|R2N)$/i.test(typeCode)) {
      return { delayedProb: 0.16, cancelledProb: 0.03, advancedProb: 0.04, delayMin: 2, delayMax: 9 };
    }
    if (/^(MD)$/i.test(typeCode)) {
      return { delayedProb: 0.14, cancelledProb: 0.03, advancedProb: 0.03, delayMin: 4, delayMax: 16 };
    }
    if (/^(AVANT|AVE|IRYO|OUIGO|INOUI|EMD)$/i.test(typeCode)) {
      return { delayedProb: 0.09, cancelledProb: 0.02, advancedProb: 0.02, delayMin: 3, delayMax: 14 };
    }
    return { delayedProb: 0.12, cancelledProb: 0.03, advancedProb: 0.03, delayMin: 3, delayMax: 12 };
  };
  const statusForOffset = (offset, profile, modeValue) => {
    if (offset < 0) return modeValue === "arrivals" ? "Arrived" : "Departed";
    if (offset <= 8) return "Boarding";
    const roll = Math.random();
    if (roll < profile.cancelledProb) return "Cancelled";
    if (roll < profile.cancelledProb + profile.delayedProb) return "Delayed";
    if (roll < profile.cancelledProb + profile.delayedProb + profile.advancedProb) return "Advanced";
    return "Scheduled";
  };
  const config = getConfig();
  const clockBase = clockBaseFromConfig(config);
  const hhmmFromOffset = (offsetMin) => hhmmFromOffsetAt(clockBase, offsetMin);
  const mode = config.mode === "arrivals" ? "arrivals" : "departures";
  const requestedStationId = req.body?.station_id != null ? Number(req.body.station_id) : null;
  const stationRow = requestedStationId != null && Number.isFinite(requestedStationId)
    ? stations.get(requestedStationId)
    : null;
  const station = stationRow?.name || config.station_name || "Madrid Puerta de Atocha";
  const stationConfig = stationRow ? getStationDisplayConfig(stationRow.id) : config;
  const routesAtStation = railRoutes.filter((r) => stationIndex(r.stations, station) >= 0);
  const requestedRegion = String(stationConfig?.routeRegion || "").trim();
  const routePoolSource = routesAtStation.length ? routesAtStation : railRoutes;
  const routePool = requestedRegion
    ? routePoolSource.filter((route) => getRouteRegion(route) === requestedRegion)
    : routePoolSource;
  if (!routePool.length && !req.body?.route_code) {
    return res.status(400).json({
      error: requestedRegion
        ? `No hay rutas disponibles para la región "${requestedRegion}" en este display.`
        : "No routes available for this display",
    });
  }
  const existing = listTrains().filter((t) => !["Departed", "Arrived"].includes(t.status));
  // Variedad: se cuenta sobre los trenes pendientes de ESTE display (antes,
  // de todas las estaciones) y se penalizan los destinos repetidos, no solo el
  // tipo de tren (ver services/trainVariety.js).
  const existingHere = existing.filter((t) => (stationRow ? t.station_id === stationRow.id : true));
  const pool = (routePool.length ? routePool : railRoutes).map((r) => ({ route: r }));
  const chosenIndex = weightedIndex(routeWeights(pool.map((p) => p.route), existingHere, routeTypeCode, station));
  // Ruta elegida por el usuario (route_code) o, si no, una al azar ponderada.
  const requestedCode = String(req.body?.route_code || "").trim();
  const requestedRoute = requestedCode ? railRoutes.find((r) => r.code === requestedCode) : null;
  if (requestedCode && !requestedRoute) return res.status(400).json({ error: `Ruta desconocida: ${requestedCode}` });
  const route = requestedRoute || pool[chosenIndex % pool.length].route;
  const routeStationIndex = stationIndex(route.stations, station);
  const currentIndex = routeStationIndex >= 0 ? routeStationIndex : 0;
  const direction = pickDirection({ stations: route.stations, currentIndex, existingHere, mode });
  const terminalIndex = direction === 1 ? route.stations.length - 1 : 0;
  // Terminales intermedios (route.turnbacks): algunos trenes acaban antes del
  // final de línea, p. ej. R15 en Reus o R16 en Tortosa. La C-2 conserva su
  // regla histórica de Xàtiva.
  const turnbackNames = route.code === "C-2" ? ["Xàtiva"] : (route.turnbacks || []);
  const turnbackIndexes = turnbackNames
    .map((name) => route.stations.indexOf(name))
    .filter((i) => i >= 0 && (direction === 1 ? i > currentIndex && i < terminalIndex : i < currentIndex && i > terminalIndex));
  const turnbackChance = route.code === "C-2" ? (direction === 1 ? 0.55 : 0) : 0.45;
  const endIndex = turnbackIndexes.length && Math.random() < turnbackChance
    ? randomItem(turnbackIndexes)
    : terminalIndex;
  const [fromIndex, toIndex] = mode === "arrivals" ? [endIndex, currentIndex] : [currentIndex, endIndex];
  const routeStops = orderedIntermediateStops(route.stations, fromIndex, toIndex);
  const op = opList.find((o) => o.name === (route.operator || "Renfe"))
    || opList.find((o) => o.name === "Renfe")
    || randomItem(opList);
  const typeCode = routeTypeCode(route);
  const type = typeList.find((t) => t.code === typeCode) || randomItem(typeList);
  const sameLineUpcoming = existingHere
    .filter((t) => t.type_code === typeCode)
    .map((t) => minutesUntilHHMM(t.scheduled_time, clockBase))
    .filter((offset) => offset > -5)
    .sort((a, b) => a - b);
  // Trenes de este panel (cualquier línea) para no repetir minuto
  const stationUpcoming = existing
    .filter((t) => (stationRow ? t.station_id === stationRow.id : true))
    .map((t) => minutesUntilHHMM(t.scheduled_time, clockBase))
    .filter((offset) => offset > -5);
  const scheduledOffset = Math.random() < 0.14
    ? -randomInt(2, 25)
    : pickScheduledOffset({ sameLine: sameLineUpcoming, others: stationUpcoming, headwayMin: route.headwayMin });
  const profile = profileForType(typeCode);
  const rawStatus = statusForOffset(scheduledOffset, profile, mode);
  const expectedOffset = rawStatus === "Delayed"
    ? scheduledOffset + randomInt(profile.delayMin, profile.delayMax)
    : rawStatus === "Advanced"
      ? Math.max(1, scheduledOffset - randomInt(1, Math.min(7, profile.delayMax)))
      : scheduledOffset;
  const status = rawStatus === "Advanced" ? "Scheduled" : rawStatus;
  // Todas las paradas hasta el destino, como en los paneles reales (la pantalla
  // las desplaza si no caben). Antes se recortaban al azar a 4–9.
  const stops = routeStops;
  // Todos los trenes (también los ya salidos) para no repetir número en el día
  const usedNumbers = new Set(listTrains().map((t) => t.number));
  const observations = pickObservation({
    language: pickDisplayLanguage(stationConfig || config),
    status,
    stops,
    destination: route.stations[toIndex],
  });

  const train = createTrain({
    number: nextTrainNumber(route.numbers, usedNumbers),
    operator_id: op.id,
    train_type_id: type.id,
    origin: route.stations[fromIndex],
    destination: route.stations[toIndex],
    stops,
    scheduled_time: hhmmFromOffset(scheduledOffset),
    expected_time: hhmmFromOffset(expectedOffset),
    platform: pickPlatform({
      options: choiceFromConfig(stationConfig, "platform", route.platforms),
      scheduled: hhmmFromOffset(scheduledOffset),
      existingHere,
    }),
    sector: randomItem(choiceFromConfig(stationConfig, "sector", [""])),
    status,
    observations,
    station_id: stationRow?.id ?? null,
  });

  ping();
  res.status(201).json(train);
});

// ----- generate train from specific route -----
r.post("/trains/from-route/:code", adminAuth, (req, res) => {
  ensureLearnedRailData();
  const railRoutes = getAllRoutes();
  const { code } = req.params;

  const route = railRoutes.find(r => r.code === code);
  if (!route) {
    return res.status(404).json({ error: `Route ${code} not found` });
  }

  const opList = req.body?.operator_id ?
    operators.list().filter(o => o.id === req.body.operator_id) :
    [operators.list().find(o => o.name === (route.operator || "Renfe")) ||
      operators.list().find(o => o.name === "Renfe") ||
      operators.list()[0]];

  const typeList = trainTypes.list();
  if (opList.length === 0 || typeList.length === 0) {
    return res.status(400).json({ error: "Missing operators or train types" });
  }

  const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  const config = getConfig();
  const mode = config.mode === "arrivals" ? "arrivals" : "departures";
  const station = config.station_name || "Madrid Puerta de Atocha";
  const stationRow = stations.list().find((s) => normalizeStation(s.name) === normalizeStation(station)) || null;
  const stationConfig = stationRow ? getStationDisplayConfig(stationRow.id) : config;
  const routeStationIndex = route.stations.indexOf(station);
  const currentIndex = routeStationIndex >= 0 ? routeStationIndex : 0;
  const direction = currentIndex === 0 ? 1 : currentIndex === route.stations.length - 1 ? -1 : randomItem([-1, 1]);
  const terminalIndex = direction === 1 ? route.stations.length - 1 : 0;
  const [fromIndex, toIndex] = mode === "arrivals" ? [terminalIndex, currentIndex] : [currentIndex, terminalIndex];

  const routeStops = orderedIntermediateStops(route.stations, fromIndex, toIndex);
  const op = opList[0];
  const type = typeList.find(t => t.code === routeTypeCode(route)) || randomItem(typeList);

  const existing = listTrains();
  const usedNumbers = new Set(existing.map(t => t.number));

  const hhmmNow = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const maxStopLimit = Math.min(9, routeStops.length);
  const stopLimit = maxStopLimit > 0 ? randomInt(Math.min(3, maxStopLimit), maxStopLimit) : 0;
  const stops = routeStops.slice(0, stopLimit);

  const train = createTrain({
    number: nextTrainNumber(route.numbers, usedNumbers),
    operator_id: op.id,
    train_type_id: type.id,
    origin: route.stations[fromIndex],
    destination: route.stations[toIndex],
    stops,
    scheduled_time: hhmmNow(),
    expected_time: hhmmNow(),
    platform: randomItem(choiceFromConfig(stationConfig, "platform", route.platforms)),
    sector: randomItem(choiceFromConfig(stationConfig, "sector", [""])),
    status: "Scheduled",
    observations: req.body?.observations || pickObservation({
      language: pickDisplayLanguage(stationConfig || config),
      status: "Scheduled",
      stops: routeStops,
      destination: route.stations[toIndex],
    }),
    station_id: stationRow?.id ?? null,
  });

  ping();
  res.status(201).json(train);
});

// ============ MULTISTATION SERVICES ENDPOINTS ============

// GET /admin/services - List all services with filters
r.get("/services", adminAuth, (req, res) => {
  const { status, operator_id } = req.query;
  const filters = {};
  if (status) filters.status = status;
  if (operator_id) filters.operator_id = Number(operator_id);

  const data = services.list(filters);
  res.json({ status: "ok", data });
});

// POST /admin/services - Create new service
r.post("/services", adminAuth, (req, res) => {
  const { number, operator_id, train_type_id, origin_place_id, destination_place_id, notes } = req.body;

  if (!number) return res.status(400).json({ status: "error", error: "number is required" });

  try {
    const service = services.create({
      number,
      operator_id: operator_id ? Number(operator_id) : null,
      train_type_id: train_type_id ? Number(train_type_id) : null,
      origin_place_id: origin_place_id ? Number(origin_place_id) : null,
      destination_place_id: destination_place_id ? Number(destination_place_id) : null,
      notes,
    });

    serviceEvents.log(service.id, null, 'service_created', { number });
    broadcast({ type: "service_created", service_id: service.id, timestamp: Date.now() });

    res.status(201).json({ status: "ok", data: service });
  } catch (error) {
    res.status(400).json({ status: "error", error: error.message });
  }
});

// GET /admin/services/:id - Get service detail with all stops
r.get("/services/:id", adminAuth, (req, res) => {
  const { id } = req.params;
  const service = services.get(Number(id));

  if (!service) return res.status(404).json({ status: "error", error: "Service not found" });

  const stops = serviceStops.listByService(service.id);
  const events = serviceEvents.listByService(service.id, 50);

  res.json({ status: "ok", data: { service, stops, events } });
});

// PATCH /admin/services/:id - Update service
r.patch("/services/:id", adminAuth, (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  const updated = services.update(Number(id), { status, notes });
  if (!updated) return res.status(404).json({ status: "error", error: "Service not found" });

  broadcast({ type: "service_updated", service_id: updated.id, timestamp: Date.now() });
  res.json({ status: "ok", data: updated });
});

// DELETE /admin/services/:id - Delete service
r.delete("/services/:id", adminAuth, (req, res) => {
  const { id } = req.params;
  services.remove(Number(id));
  broadcast({ type: "service_deleted", service_id: Number(id), timestamp: Date.now() });
  res.status(204).send();
});

// POST /admin/services/:id/cancel - Cancel service
r.post("/services/:id/cancel", adminAuth, (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const cancelled = services.cancel(Number(id), reason || "Cancelled by operator");
  if (!cancelled) return res.status(404).json({ status: "error", error: "Service not found" });

  broadcast({ type: "service_cancelled", service_id: cancelled.id, reason, timestamp: Date.now() });
  res.json({ status: "ok", data: cancelled });
});

// ============ SERVICE STOPS ENDPOINTS ============

// GET /admin/services/:serviceId/stops - List stops for a service
r.get("/services/:serviceId/stops", adminAuth, (req, res) => {
  const { serviceId } = req.params;
  const stops = serviceStops.listByService(Number(serviceId));
  res.json({ status: "ok", data: stops });
});

// POST /admin/services/:serviceId/stops - Create a stop
r.post("/services/:serviceId/stops", adminAuth, (req, res) => {
  const { serviceId } = req.params;
  const { station_id, stop_number, stop_type, arrival_scheduled, departure_scheduled, platform, sector, notes } = req.body;

  if (!station_id || !stop_number || !stop_type) {
    return res.status(400).json({ status: "error", error: "station_id, stop_number, stop_type are required" });
  }

  try {
    const stop = serviceStops.create({
      service_id: Number(serviceId),
      station_id: Number(station_id),
      stop_number: Number(stop_number),
      stop_type,
      arrival_scheduled,
      departure_scheduled,
      platform,
      sector,
      notes,
    });

    serviceEvents.log(Number(serviceId), stop.id, 'stop_created', { stop_number });
    broadcast({ type: "service_stop_created", service_id: Number(serviceId), stop_id: stop.id, timestamp: Date.now() });

    res.status(201).json({ status: "ok", data: stop });
  } catch (error) {
    res.status(400).json({ status: "error", error: error.message });
  }
});

// PATCH /admin/services/:serviceId/stops/:stopId - Update a stop
r.patch("/services/:serviceId/stops/:stopId", adminAuth, (req, res) => {
  const { stopId } = req.params;
  const { platform, sector, notes, delay_locked } = req.body;

  const updated = serviceStops.update(Number(stopId), { platform, sector, notes, delay_locked });
  if (!updated) return res.status(404).json({ status: "error", error: "Stop not found" });

  broadcast({ type: "service_stop_updated", stop_id: updated.id, timestamp: Date.now() });
  res.json({ status: "ok", data: updated });
});

// DELETE /admin/services/:serviceId/stops/:stopId - Delete a stop
r.delete("/services/:serviceId/stops/:stopId", adminAuth, (req, res) => {
  const { stopId } = req.params;
  serviceStops.remove(Number(stopId));
  broadcast({ type: "service_stop_deleted", stop_id: Number(stopId), timestamp: Date.now() });
  res.status(204).send();
});

// POST /admin/services/:serviceId/stops/reorder - Reorder stops
r.post("/services/:serviceId/stops/reorder", adminAuth, (req, res) => {
  const { serviceId } = req.params;
  const { order } = req.body;  // array of stop IDs in new order

  if (!Array.isArray(order)) {
    return res.status(400).json({ status: "error", error: "order must be an array" });
  }

  const reordered = serviceStops.reorder(Number(serviceId), order);
  broadcast({ type: "service_stops_reordered", service_id: Number(serviceId), timestamp: Date.now() });
  res.json({ status: "ok", data: reordered });
});

// ============ SERVICE STOP OPERATIONS ============

// POST /admin/stops/:stopId/arrival - Mark arrival
r.post("/stops/:stopId/arrival", adminAuth, (req, res) => {
  const { stopId } = req.params;
  const { actual_time, platform } = req.body;

  if (!actual_time) {
    return res.status(400).json({ status: "error", error: "actual_time is required" });
  }

  const updated = serviceStops.markArrival(Number(stopId), actual_time, platform);
  if (!updated) return res.status(404).json({ status: "error", error: "Stop not found" });

  broadcast({
    type: "service_stop_state_changed",
    stop_id: updated.id,
    service_id: updated.service_id,
    new_state: "Arrived",
    delay_minutes: updated.delay_minutes,
    timestamp: Date.now()
  });

  res.json({ status: "ok", data: updated });
});

// POST /admin/stops/:stopId/departure - Mark departure
r.post("/stops/:stopId/departure", adminAuth, (req, res) => {
  const { stopId } = req.params;
  const { actual_time } = req.body;

  if (!actual_time) {
    return res.status(400).json({ status: "error", error: "actual_time is required" });
  }

  const updated = serviceStops.markDeparture(Number(stopId), actual_time);
  if (!updated) return res.status(404).json({ status: "error", error: "Stop not found" });

  broadcast({
    type: "service_stop_state_changed",
    stop_id: updated.id,
    service_id: updated.service_id,
    new_state: "Departed",
    timestamp: Date.now()
  });

  res.json({ status: "ok", data: updated });
});

// POST /admin/stops/:stopId/pass - Mark as passed (no stop)
r.post("/stops/:stopId/pass", adminAuth, (req, res) => {
  const { stopId } = req.params;
  const { actual_time } = req.body;

  if (!actual_time) {
    return res.status(400).json({ status: "error", error: "actual_time is required" });
  }

  const updated = serviceStops.markPass(Number(stopId), actual_time);
  if (!updated) return res.status(404).json({ status: "error", error: "Stop not found" });

  broadcast({
    type: "service_stop_state_changed",
    stop_id: updated.id,
    service_id: updated.service_id,
    new_state: "Passed",
    timestamp: Date.now()
  });

  res.json({ status: "ok", data: updated });
});

// POST /admin/stops/:stopId/delay - Add delay
r.post("/stops/:stopId/delay", adminAuth, (req, res) => {
  const { stopId } = req.params;
  const { minutes, reason } = req.body;

  if (!minutes || isNaN(minutes)) {
    return res.status(400).json({ status: "error", error: "minutes is required and must be a number" });
  }

  const updated = serviceStops.addDelay(Number(stopId), Number(minutes), reason || "Manual adjustment");
  if (!updated) return res.status(404).json({ status: "error", error: "Stop not found" });

  broadcast({
    type: "service_stop_delayed",
    stop_id: updated.id,
    service_id: updated.service_id,
    delay_minutes: updated.delay_minutes,
    reason: reason || "Manual adjustment",
    timestamp: Date.now()
  });

  res.json({ status: "ok", data: updated });
});

// ============ CRITICAL: BOARD DISPLAY ENDPOINT ============

// GET /stations/:stationId/board?mode=departures|arrivals|all
// Returns all service information needed for departure/arrival boards
r.get("/stations/:stationId/board", (req, res) => {
  const { stationId } = req.params;
  const { mode = "departures" } = req.query;
  const station = stations.list().find(s => s.id === Number(stationId));

  if (!station) {
    return res.status(404).json({ status: "error", error: "Station not found" });
  }
  const stationConfig = getStationDisplayConfig(station.id);

  // Legacy: Get trains from old table
  const trains = listTrains(Number(stationId));

  // New: Get services with stops at this station
  const allServices = services.list();
  const servicesWithStops = allServices
    .map(svc => {
      const stops = serviceStops.listByService(svc.id);
      return { service: svc, stops };
    })
    .filter(({ stops }) => stops.some(s => s.station_id === Number(stationId)))
    .map(({ service, stops }) => {
      const stopAtStation = stops.find(s => s.station_id === Number(stationId));
      return {
        ...service,
        stop_here: stopAtStation,
        all_stops: stops,
      };
    });

  // Filter by mode if provided
  const filtered = mode !== "all" ? {
    mode,
    trains: trains.filter(t => t.status !== "Cancelled"),
    services: servicesWithStops.filter(s => s.status !== "Cancelled"),
  } : {
    mode: "all",
    trains,
    services: servicesWithStops,
  };

  // Normalize trains to board row format
  const normalizedTrains = filtered.trains.map((train, idx) => ({
    stopId: train.id,
    serviceId: train.id,
    number: train.number,
    operatorName: train.operator_name || "",
    operatorLogo: train.operator_logo || null,
    trainTypeCode: train.type_code || "",
    trainTypeName: train.type_name || "",
    trainTypeColor: train.type_color || null,
    trainTypeLogo: train.type_logo || null,
    trainTypeDestinationIcon: train.type_destination_icon || null,
    destination: train.destination || "—",
    origin: train.origin || "—",
    stopsText: train.stops && train.stops.length > 0 ? train.stops.join(" · ") : "",
    time: train.scheduled_time || "—",
    expectedTime: train.expected_time || train.scheduled_time || "—",
    platform: train.platform || "?",
    sector: train.sector || "",
    status: train.status || "Scheduled",
    notes: train.observations || "",
  }));

  // Normalize services to board row format
  const normalizedServices = filtered.services.map((svc, idx) => {
    const stopAtStation = svc.stop_here;
    const stopsText = svc.all_stops
      .sort((a, b) => (a.stop_order || 0) - (b.stop_order || 0))
      .map(s => {
        const st = stations.list().find(x => x.id === s.station_id);
        return st?.name || "?";
      })
      .join(" · ");

    const trainType = svc.train_type_id ? trainTypes.list().find(t => t.id === svc.train_type_id) : null;
    return {
      stopId: svc.id,
      serviceId: svc.id,
      number: svc.number || "?",
      operatorName: svc.operator_id ? operators.list().find(o => o.id === svc.operator_id)?.name || "" : "",
      operatorLogo: svc.operator_logo || null,
      trainTypeCode: trainType?.code || "",
      trainTypeName: trainType?.name || "",
      trainTypeColor: trainType?.color || null,
      trainTypeLogo: svc.train_type_logo || null,
      trainTypeDestinationIcon: trainType?.destination_icon_url || null,
      destination: svc.destination_place_id ? places.list().find(p => p.id === svc.destination_place_id)?.name || "—" : "—",
      origin: svc.origin_place_id ? places.list().find(p => p.id === svc.origin_place_id)?.name || "—" : "—",
      stopsText: stopsText,
      time: stopAtStation?.scheduled_time || "—",
      expectedTime: stopAtStation?.expected_time || stopAtStation?.scheduled_time || "—",
      platform: stopAtStation?.platform || "?",
      sector: stopAtStation?.sector || "",
      status: svc.status || "Scheduled",
      notes: svc.notes || "",
    };
  });

  // Combine and return in format expected by Display.tsx
  res.json({
    status: "ok",
    station: {
      id: station.id,
      name: station.name,
      displayName: stationConfig?.station_name || station.display_name || station.name,
    },
    mode: filtered.mode,
    timestamp: Date.now(),
    rows: [...normalizedTrains, ...normalizedServices],
  });
});

export default r;
