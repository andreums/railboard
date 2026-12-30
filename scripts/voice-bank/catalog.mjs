// Catálogo de todos los trozos de megafonía en un idioma (es, ca o va), sacado del propio RailBoard
// (plantillas, avisos, causas) y de los datos de una instalación.
//   node scripts/voice-bank/catalog.mjs --url https://mi-railboard --out catalogo.json [--places used|all] [--lang es|ca|va] [--texts textos.json]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const url = arg("url", "http://localhost:4000").replace(/\/$/, "");
const out = arg("out", "catalogo.json");
const allPlaces = arg("places", "used") === "all";

const lang = arg("lang", "es");
const word = {
  es: { platform: "vía", pending: "vía pendiente de asignar", minute: "minuto", minutes: "minutos", and: "y" },
  ca: { platform: "via", pending: "via pendent d'assignar", minute: "minut", minutes: "minuts", and: "i" },
}[lang === "va" ? "ca" : lang];
if (!word) throw new Error(`Idioma no admitido: ${lang}`);

const require = createRequire(path.join(root, "frontend/package.json"));
const { createServer } = await import(require.resolve("vite"));
const vite = await createServer({ root: path.join(root, "frontend"), configFile: false, logLevel: "error", server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true } });
const tts = await vite.ssrLoadModule("/src/lib/tts.ts");
const ambient = await vite.ssrLoadModule("/src/lib/ambientAnnouncements.ts");
const numbers = await vite.ssrLoadModule("/src/lib/spokenNumbers.ts");
const { OBSERVATION_BANK } = await import(path.join(root, "backend/src/services/observations.js"));

const get = async (route) => { const r = await fetch(url + route); if (!r.ok) throw new Error(`${route}: ${r.status}`); return r.json(); };
const config = await get("/admin/config");
const stations = await get("/admin/stations");
// Cada pantalla tiene su configuración y sus plantillas. `texts` son los avisos exactos que pediría hoy.
const trains = [];
const configs = [config];
const texts = [];
for (const s of stations) {
  if (!s.uuid) continue;
  const own = await get(`/admin/stations/${s.uuid}/config`);
  const list = await get(`/admin/trains?station_id=${s.uuid}`);
  configs.push(own);
  trains.push(...list);
  const forced = { ...own, language: lang, languages: [lang], tts_voice: "piper:x", tts_voice_map: "{}" };
  for (const train of list) {
    for (const type of tts.ANNOUNCEMENT_TYPES) {
      if (["non_stop", "last_call", "connections"].includes(type)) continue; // se lanzan a mano
      const address = tts.announcementAudioUrl(train, forced, lang, type);
      if (address) texts.push(new URL(address, url).searchParams.get("text"));
    }
  }
}

const items = new Map();
const add = (group, text) => {
  const spoken = tts.spokenPronunciation(numbers.spokenNumbers(String(text), lang), lang).replace(/\s+/g, " ").replace(/^[\s,.:;]+/, "").trim();
  if (/[\p{L}\p{N}]/u.test(spoken) && !spoken.includes("{") && !items.has(spoken)) items.set(spoken, group);
};
const sentences = (text) => String(text).match(/[^.:!?]+[.:!?]*/g) || [];
const unique = (list) => [...new Set(list.map((v) => String(v || "").trim()).filter((v) => v && v !== "-"))];
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// 1. Fórmulas: lo que queda de cada plantilla al quitar los datos. «vía», «sector» y «minutos» van con su valor.
const templates = [];
for (const type of tts.ANNOUNCEMENT_TYPES) {
  templates.push(tts.defaultTemplate(type, lang), ...configs.map((c) => tts.getAnnouncementTemplate(c, type, lang)));
}
for (const template of templates) {
  for (const literal of template.split(/\{\??[^}]+\}/)) {
    const clean = literal.replace(/\b(v[ií]a|sector)\s*$/i, "").replace(/^\s*(minutos|minuts)\b/i, "");
    for (const part of sentences(clean)) add("formulas", part);
  }
}
for (const stops of [["X"], ["X", "Y"]]) add("formulas", tts.renderTemplate("{stops_phrase}", { stops }, lang).split(" X")[0]);
// Los trenes que van por su línea introducen las paradas con «por»/«per».
if (lang !== "es") add("formulas", tts.renderTemplate("{via_phrase}", { stops: ["X"] }, lang).split(" X")[0]);
for (const train of [{ type_name: "Media Distancia", type_code: "MD" }, { type_name: "AVE", type_code: "AVE" }]) {
  for (const part of sentences(tts.fareNotice(train, "departures", lang))) add("formulas", part);
}
for (const notice of tts.trainFlagNotices({ short_train: 1, accessible: 1 }, "departures", lang)) for (const part of sentences(notice)) add("formulas", part);

// 2. Tipos de tren y servicios.
const types = await get("/admin/train-types").catch(() => []);
for (const t of [...types.map((t) => ({ type_name: t.name, type_code: t.code })), ...trains]) add("servicios", tts.serviceLabel(t, lang));

for (const t of trains) add("servicios", tts.serviceLabel(t, lang, false));
// Letras delante del número («CV 33»).
for (const t of trains) add("servicios", String(t.number || "").match(/^\p{L}+/u)?.[0] || "");
for (const end of [",", "."]) add("vias", `${word.pending}${end}`);

// 3. Vías, sectores, minutos y horas, como los dice la aplicación.
for (const n of unique([...range(1, 30).map(String), ...trains.map((t) => t.platform)])) for (const end of [",", "."]) add("vias", `${word.platform} ${n.replace(/^0+(?=\d)/, "")}${end}`);
for (const s of "ABCDEF") for (const end of [",", "."]) add("vias", `sector ${s}${end}`);
for (const n of range(0, 59)) for (const end of [",", "."]) add("minutos", `${n} ${n === 1 ? word.minute : word.minutes}${end}`);
for (const n of [...range(60, 120), 150, 180, 240]) add("minutos", `${n} ${word.minutes}`);
// Un retraso sin dato se queda en «minutos»; y la plantilla dice «1 minutos».
for (const end of [",", "."]) { add("minutos", `${word.minutes}${end}`); add("minutos", `1 ${word.minutes}${end}`); }
for (const h of range(0, 23)) { const hour = tts.spokenTime(`${h}:00`, lang); add("horas", `${hour},`); add("horas", `${hour} ${word.and}`); }

// 4. Destinos, orígenes y paradas.
const used = unique(trains.flatMap((t) => [t.destination, t.origin, ...(t.stops || []), ...tts.splitPlaces(t.from_places)]));
const places = allPlaces ? unique([...used, ...(await get("/admin/places")).map((p) => p.name)]) : used;
const ordered = [...used, ...places.filter((p) => !used.includes(p))];
for (const place of ordered) { add("lugares", `${place},`); add("lugares", `${place}.`); }
// «Procedente de A y B»: solo las paradas de una lista van con comas.
for (const t of trains) {
  const from = tts.splitPlaces(t.from_places);
  if (from.length > 1) add("lugares", `${tts.joinPlaces(["X", from.at(-1)], lang).slice(2)},`);
}

// 5. Causas, observaciones y locuciones de estación, frase a frase.
for (const list of Object.values(OBSERVATION_BANK[lang === "va" ? "ca" : lang])) for (const text of list) if (!text.includes("{")) add("causas", `${text}.`);
for (const message of ambient.AMBIENT_MESSAGES) for (const part of sentences(message.text[ambient.toLang(lang)])) add("locuciones", part);

// 6. Números de tren: «treinta y cinco mil» + «quinientos uno».
for (const n of range(1, 99)) add("numeros", numbers.spokenNumbers(String(n * 1000), lang));
for (const n of range(1, 999)) add("numeros", String(n));

await vite.close();
// Primero lo que más se usa en los avisos de hoy: así una generación a medias ya sirve.
const words = (t) => ` ${String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const corpus = texts.map(words);
const uses = (text) => { const w = words(text); return corpus.reduce((n, t) => n + (t.includes(w) ? 1 : 0), 0); };
const list = [...items].map(([text, group]) => ({ text, group, uses: uses(text), ...(lang === "es" ? {} : { lang }) })).sort((a, b) => b.uses - a.uses);
const textsOut = arg("texts", "");
if (textsOut) writeFileSync(textsOut, JSON.stringify(texts));
writeFileSync(out, JSON.stringify(list, null, 1));
const count = list.reduce((acc, i) => ({ ...acc, [i.group]: (acc[i.group] || 0) + 1 }), {});
console.log(count, "total", list.length);
