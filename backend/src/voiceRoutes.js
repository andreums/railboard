/**
 * Rutas de Voice Studio y de las voces del servidor (/admin/tts/* y /admin/voice/*).
 * El control de acceso es el de routes.js; railboard-voice no se expone fuera.
 */
import multer from "multer";
import { db } from "./db.js";
import { listOfflineVoices, synthesize, TtsError, MAX_TTS_CHARS } from "./services/offlineTts.js";
import * as voice from "./services/voiceService.js";

const HISTORY_LIMIT = 500;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    const status = err instanceof voice.VoiceServiceError || err instanceof TtsError ? err.status : 500;
    res.status(status).json({ error: err.message || "Error de síntesis" });
  }
};

/** Nombres de las estaciones cuya megafonía usa el perfil. */
function stationsUsing(profileId) {
  const like = `%piper:${profileId}.%`; // los ids de perfil no llevan % ni _
  const names = db.prepare(
    "SELECT s.name FROM station_display_configs c JOIN stations s ON s.id = c.station_id WHERE c.config_json LIKE ? ORDER BY s.name",
  ).all(like).map((r) => r.name);
  const global = db.prepare("SELECT 1 FROM config WHERE key IN ('tts_voice', 'tts_voice_map') AND value LIKE ?").get(like);
  return global ? ["la configuración general de voz", ...names] : names;
}

/** Solo pasan al servicio los campos conocidos. */
const pick = (source, keys) => Object.fromEntries(keys.filter((k) => source?.[k] !== undefined && source[k] !== null && source[k] !== "").map((k) => [k, source[k]]));
const SYNTH_FIELDS = ["text", "voice", "language", "effects", "speed", "pitch", "chime"];
const PROFILE_FIELDS = ["name", "description", "voices", "speed", "sentence_pause", "volume_db", "pitch", "pronunciations", "effects", "own_voice", "consent", "public"];
const uploadSample = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } }).single("sample");

/** Las voces clonadas de otra organización no existen para esta. */
const visibleTo = (orgId) => (p) => !p.clone || p.organization === null || p.organization === orgId;
const profileOf = (profiles, voiceId) => profiles.find((p) => p.id === String(voiceId).split(".")[0]);

async function assertOwnVoice(req, voiceId) {
  const profile = profileOf((await voice.voiceCatalog()).profiles, voiceId);
  if (profile && !visibleTo(req.org.id)(profile)) throw new voice.VoiceServiceError(404, "Voz o perfil desconocido");
}

function record(req, entry) {
  db.prepare(
    "INSERT INTO voice_history (organization_id, station_id, voice, languages, text, audio_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(req.org.id, entry.stationId || null, entry.voice, entry.languages, entry.text, entry.audioId, req.user?.username || null);
  db.prepare(
    "DELETE FROM voice_history WHERE organization_id = ? AND id NOT IN (SELECT id FROM voice_history WHERE organization_id = ? ORDER BY id DESC LIMIT ?)",
  ).run(req.org.id, req.org.id, HISTORY_LIMIT);
}

export function registerVoiceRoutes(r, { orgViewer, orgEditor, platformOnly }) {
  // Públicas: el display las usa para la megafonía.
  r.get("/tts/voices", handle(async (_req, res) => {
    if (!voice.voiceServiceUrl()) return res.json(listOfflineVoices());
    // Si el servicio está caído, lista vacía: el panel sigue con las voces del navegador.
    res.json(await voice.listServiceVoices().catch(() => []));
  }));

  r.get("/tts/speak", handle(async (req, res) => {
    const id = String(req.query.voice || "");
    const text = String(req.query.text || "");
    if (!voice.voiceServiceUrl()) {
      const file = await synthesize(id, text);
      res.set("Cache-Control", "public, max-age=86400");
      return res.type("audio/wav").sendFile(file);
    }
    if (text.length > MAX_TTS_CHARS) throw new TtsError(400, `Texto demasiado largo (máx. ${MAX_TTS_CHARS} caracteres)`);
    const profile = profileOf((await voice.voiceCatalog()).profiles, id);
    // Esta ruta es pública: una voz clonada privada no se puede usar desde ella.
    if (profile?.clone && !profile.public) throw new TtsError(404, "Voz no disponible");
    // Sin señal previa: la pantalla ya pone la sintonía de la estación.
    const out = await voice.synthesizeAudio({ text, voice: id, chime: false });
    // Un perfil se puede editar: el navegador debe volver a preguntar.
    res.set("Cache-Control", id.includes(".es") || id.includes(".ca") || id.includes(".en") ? "no-cache" : "public, max-age=86400");
    await voice.sendAudio(req, res, out.id);
  }));

  // El id es el hash del contenido; un <audio> no puede enviar credenciales.
  r.get("/voice/audio/:id", handle(async (req, res) => {
    await voice.sendAudio(req, res, req.params.id);
  }));

  r.get("/voice/status", orgViewer, handle(async (_req, res) => {
    if (!voice.voiceServiceUrl()) return res.json({ enabled: false });
    const [health, cache] = await Promise.all([voice.voiceHealth(), voice.voiceCacheStats()]);
    res.json({ enabled: true, health, cache });
  }));
  r.get("/voice/catalog", orgViewer, handle(async (req, res) => {
    const catalog = await voice.voiceCatalog();
    catalog.profiles = catalog.profiles.filter(visibleTo(req.org.id));
    // El registro de consentimiento lleva datos de una persona: solo lo ve quien administra la plataforma.
    if (!req.user.is_platform_admin) catalog.profiles = catalog.profiles.map(({ consent: _consent, ...p }) => p);
    res.json(catalog);
  }));
  r.post("/voice/profiles", platformOnly, handle(async (req, res) => res.status(201).json(await voice.createProfile(pick(req.body, ["id", ...PROFILE_FIELDS])))));
  const receiveSample = (req, res, next) => uploadSample(req, res, (err) => {
    if (!err) return next();
    res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "La muestra no puede pasar de 15 MB" : "No se ha podido recibir el audio" });
  });
  r.post("/voice/clone", platformOnly, orgEditor, receiveSample, handle(async (req, res) => {
    if (!req.file) throw new voice.VoiceServiceError(400, "Falta el archivo de audio");
    const fields = pick(req.body, ["name", "speaker", "consent", "public"]);
    res.status(201).json(await voice.cloneVoice({ buffer: req.file.buffer, name: req.file.originalname }, { ...fields, organization: req.org.id }));
  }));
  r.put("/voice/profiles/:id", platformOnly, handle(async (req, res) => res.json(await voice.updateProfile(req.params.id, pick(req.body, PROFILE_FIELDS)))));
  r.delete("/voice/profiles/:id", platformOnly, handle(async (req, res) => {
    const { profiles } = await voice.voiceCatalog();
    const profile = profiles.find((p) => p.id === req.params.id);
    // Uno de serie solo se restaura; uno propio no se borra si una estación lo usa.
    if (profile && !profile.builtin) {
      const used = stationsUsing(req.params.id);
      if (used.length) return res.status(409).json({ error: `Lo usan estas estaciones: ${used.join(", ")}` });
    }
    res.json(await voice.deleteProfile(req.params.id));
  }));
  r.delete("/voice/cache", platformOnly, handle(async (_req, res) => res.json(await voice.clearVoiceCache())));

  r.post("/voice/preview", orgEditor, handle(async (req, res) => {
    await assertOwnVoice(req, req.body?.voice);
    res.json(await voice.synthesizeAudio(pick(req.body, SYNTH_FIELDS)));
  }));

  r.post("/voice/announcements", orgEditor, handle(async (req, res) => {
    const body = pick(req.body, ["voice", "languages", "template", "variables", "texts"]);
    await assertOwnVoice(req, body.voice);
    const out = await voice.generateAnnouncement(body);
    const stationId = Number(req.body?.station_id) || null;
    const own = stationId && db.prepare("SELECT 1 FROM stations WHERE id = ? AND organization_id = ?").get(stationId, req.org.id);
    record(req, {
      stationId: own ? stationId : null,
      voice: body.voice,
      languages: (body.languages || ["es"]).join(","),
      // cada idioma por separado, para poder repetir el anuncio aunque se haya vaciado la caché
      text: JSON.stringify(out.parts.map((p, i) => ({ language: (body.languages || ["es"])[i], text: p.text }))),
      audioId: out.id,
    });
    res.json(out);
  }));

  r.get("/voice/history", orgViewer, (req, res) => {
    res.json(
      db.prepare(
        `SELECT h.id, h.voice, h.languages, h.text, h.audio_id, h.created_by, h.created_at, h.station_id, s.name AS station_name
           FROM voice_history h LEFT JOIN stations s ON s.id = h.station_id
          WHERE h.organization_id = ? ORDER BY h.id DESC LIMIT 50`,
      ).all(req.org.id).map(({ text, ...row }) => {
        const parts = JSON.parse(text);
        return { ...row, parts, text: parts.map((p) => p.text).join(" ") };
      }),
    );
  });
}
