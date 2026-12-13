/**
 * Voces sin conexión con Piper (https://github.com/rhasspy/piper).
 *
 * El motor y las voces viven FUERA del repo, en RAILBOARD_TTS_DIR
 * (por defecto ~/.railboard/tts), y se instalan con
 * scripts/install-offline-voices.sh. Si no están instalados, la lista de
 * voces sale vacía y todo sigue funcionando con las voces del navegador.
 *
 * El audio generado se guarda en caché (mismo texto + voz → mismo WAV).
 */
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";

export const MAX_TTS_CHARS = 600;
const SYNTH_TIMEOUT_MS = 30_000;

export const ttsDir = () => process.env.RAILBOARD_TTS_DIR || path.join(os.homedir(), ".railboard", "tts");
const voicesDir = () => path.join(ttsDir(), "voices");
const cacheDir = () => path.join(ttsDir(), "cache");
// En Docker el motor va dentro de la imagen (RAILBOARD_PIPER_PYTHON) y solo las voces y la caché
// están en el volumen; en local, el motor vive junto a las voces (scripts/install-offline-voices.sh).
const pythonBin = () => process.env.RAILBOARD_PIPER_PYTHON || path.join(ttsDir(), "venv", "bin", "python");

const prettyName = (id) => {
  // "eu_ES-antton-medium" → "Antton"
  const parts = id.split("-");
  const n = (parts[1] || id).split("_").pop(); // "upc_ona" → "ona"
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** Voces instaladas: [{ id, name, lang: "eu-ES", quality }]. */
export function listOfflineVoices() {
  let files = [];
  try {
    files = fs.readdirSync(voicesDir());
  } catch {
    return [];
  }
  if (!fs.existsSync(pythonBin())) return [];
  return files
    .filter((f) => f.endsWith(".onnx") && files.includes(`${f}.json`))
    .map((f) => {
      const id = f.slice(0, -".onnx".length);
      let lang = id.split("-")[0];
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(voicesDir(), `${f}.json`), "utf8"));
        lang = cfg?.language?.code || lang;
      } catch {
        /* config ilegible: se usa el prefijo del nombre */
      }
      return { id, name: prettyName(id), lang: String(lang).replace("_", "-"), quality: id.split("-")[2] || "" };
    })
    .sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

export class TtsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Genera (o reutiliza de la caché) el WAV de `text` con la voz `voiceId`. Devuelve su ruta. */
export async function synthesize(voiceId, text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) throw new TtsError(400, "Texto vacío");
  if (clean.length > MAX_TTS_CHARS) throw new TtsError(400, `Texto demasiado largo (máx. ${MAX_TTS_CHARS} caracteres)`);
  const voice = listOfflineVoices().find((v) => v.id === voiceId);
  if (!voice) throw new TtsError(404, "Voz sin conexión no instalada");

  const key = crypto.createHash("sha256").update(`${voice.id}\n${clean}`).digest("hex").slice(0, 32);
  fs.mkdirSync(cacheDir(), { recursive: true });
  const out = path.join(cacheDir(), `${key}.wav`);
  if (fs.existsSync(out) && fs.statSync(out).size > 44) return out;

  const tmp = `${out}.${process.pid}.${Date.now()}.part`;
  await new Promise((resolve, reject) => {
    const child = spawn(pythonBin(), ["-m", "piper", "-m", path.join(voicesDir(), `${voice.id}.onnx`), "-f", tmp], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new TtsError(504, "La síntesis de voz ha tardado demasiado"));
    }, SYNTH_TIMEOUT_MS);
    child.stderr.on("data", (d) => {
      stderr += d.toString().slice(0, 2000);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new TtsError(500, `No se pudo ejecutar Piper: ${err.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(tmp)) resolve();
      else reject(new TtsError(500, `Piper falló (código ${code}): ${stderr.trim().split("\n").pop() || ""}`));
    });
    child.stdin.end(clean);
  });
  fs.renameSync(tmp, out);
  return out;
}
