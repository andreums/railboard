/**
 * Cliente de railboard-voice (microservicio de síntesis). Se usa cuando
 * RAILBOARD_VOICE_URL está definida (Docker); sin ella, offlineTts.js sigue
 * llamando a Piper en local, como hasta ahora.
 */
import crypto from "crypto";

const LANG_TAG = { es: "es-ES", ca: "ca-ES", en: "en-US" };
const TIMEOUT_MS = 60_000;

export const voiceServiceUrl = () => String(process.env.RAILBOARD_VOICE_URL || "").replace(/\/+$/, "");

export class VoiceServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function call(path, { method = "GET", body, form, headers = {} } = {}) {
  if (!voiceServiceUrl()) throw new VoiceServiceError(503, "El servicio de voz no está configurado (RAILBOARD_VOICE_URL)");
  let response;
  try {
    response = await fetch(`${voiceServiceUrl()}${path}`, {
      method,
      headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
      signal: AbortSignal.timeout(form ? TIMEOUT_MS * 2 : TIMEOUT_MS),
    });
  } catch (err) {
    throw Object.assign(new VoiceServiceError(503, `El servicio de voz no responde: ${err.message}`), { unreachable: true });
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    // 422 de FastAPI trae una lista de errores
    const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail;
    throw new VoiceServiceError(response.status, detail || `Error del servicio de voz (${response.status})`);
  }
  return response;
}

const json = async (path, options) => (await call(path, options)).json();

export const voiceHealth = () => json("/health");
export const voiceCatalog = () => json("/voices");
export const voiceCacheStats = () => json("/cache/stats");
export const clearVoiceCache = () => json("/cache", { method: "DELETE" });
export const createProfile = (body) => json("/voices", { method: "POST", body });
/** `sample` es { buffer, name }; `fields`, los datos del formulario. */
export function cloneVoice(sample, fields) {
  const form = new FormData();
  form.append("sample", new Blob([sample.buffer]), sample.name || "muestra");
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  return json("/voices/clone", { method: "POST", form });
}
export const updateProfile = (id, body) => json(`/voices/${encodeURIComponent(id)}`, { method: "PUT", body });
export const deleteProfile = (id) => json(`/voices/${encodeURIComponent(id)}`, { method: "DELETE" });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const RETRY_MS = [500, 1000, 2000, 3000];

/** Si la cola está llena se espera y se reintenta: una pantalla no debe perder su aviso. */
export async function synthesizeAudio(body, { retries = RETRY_MS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await json("/synthesize", { method: "POST", body });
    } catch (err) {
      // solo se reintenta la cola llena: si el servicio no está, mejor avisar ya
      if (err.status !== 503 || err.unreachable || attempt >= retries.length) throw err;
      await sleep(retries[attempt]);
    }
  }
}
export const generateAnnouncement = (body) => json("/announcements/generate", { method: "POST", body });

const AUDIO_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];

// Solo un rango sencillo: el valor llega de un visitante anónimo y las listas de rangos pueden
// disparar el consumo del servidor que las procesa.
const SINGLE_RANGE = /^bytes=(\d{1,12}-\d{0,12}|-\d{1,12})$/;

/** Envía el audio del servicio tal cual, con peticiones por rangos (Safari e iOS las necesitan). */
export async function sendAudio(req, res, id) {
  if (!/^[0-9a-f]{32}$/.test(id)) throw new VoiceServiceError(404, "Audio no encontrado");
  const header = req.get("Range");
  const range = header && SINGLE_RANGE.test(header) ? header : null;
  const upstream = await call(`/audio/${id}`, { headers: range ? { Range: range } : {} });
  res.status(upstream.status);
  for (const name of AUDIO_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) res.set(name, value);
  }
  res.set("X-Synthetic-Voice", "true");
  res.end(Buffer.from(await upstream.arrayBuffer()));
}

/** Voces instaladas y, detrás, cada perfil en cada idioma que tenga voz («clasica.es»). */
export async function listServiceVoices() {
  const { voices, profiles } = await voiceCatalog();
  const installed = new Set(voices.map((v) => v.id));
  const base = voices.map(({ id, name, lang, quality }) => ({ id, name, lang, quality }));
  // Una voz clonada solo llega a las listas públicas si quien la creó lo pidió.
  const fromProfiles = profiles.filter((p) => !p.clone || p.public).flatMap((p) =>
    Object.entries(p.voices)
      .filter(([, model]) => installed.has(model))
      .map(([lang, model]) => ({ id: `${p.id}.${lang}`, name: p.name, lang: LANG_TAG[lang] || lang, quality: "perfil", ...(p.clone?.startsWith("bank:") ? { kind: "bank" } : {}), rev: crypto.createHash("sha256").update(JSON.stringify([p, model])).digest("hex").slice(0, 12) })),
  );
  return [...base, ...fromProfiles];
}
