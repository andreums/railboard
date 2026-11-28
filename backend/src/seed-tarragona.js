/**
 * Seed de simulación: salidas de Tarragona.
 *
 * Reproduce las 30 primeras salidas del panel público de Tarragona
 * (foto del 2026-11-28 a las 21:17, en fixtures/tarragona-snapshot.json),
 * con sus paradas, vías, retrasos y observaciones. Las horas se recalculan respecto al momento actual
 * manteniendo los mismos intervalos, para que el panel parezca "en vivo".
 *
 * Los logos son SVG genéricos propios (texto sobre pastilla), no los
 * logotipos oficiales de los operadores.
 *
 *   npm run seed:tarragona
 */
import { db, operators, trainTypes, stations, createTrain, setConfig } from "./db.js";
import { writeOperatorLogo } from "./services/operatorLogos.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, "../uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

function saveSvg(name, svg) {
  const filename = `${name}.svg`;
  fs.writeFileSync(path.join(uploadsDir, filename), svg);
  return `/uploads/${filename}`;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Pastilla de línea (p. ej. "R15") que aparece antes del destino. */
const lineBadge = (label, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100">
  <rect width="120" height="100" rx="8" fill="${bg}"/>
  <text x="60" y="68" font-size="56" font-weight="700" text-anchor="middle" fill="white" font-family="Arial, sans-serif">${esc(label)}</text>
</svg>`;

/** Logo de producto: pastilla blanca con el nombre del servicio. */
const productLogo = (line1, line2, accent) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 265 80">
  <rect width="265" height="80" rx="10" fill="white"/>
  <rect x="10" y="10" width="60" height="60" rx="6" fill="${accent}"/>
  <text x="40" y="54" font-size="40" font-weight="700" text-anchor="middle" fill="white" font-family="Arial, sans-serif">R</text>
  ${line2
    ? `<text x="84" y="36" font-size="27" fill="#4b5354" font-family="Arial, sans-serif">${esc(line1)}</text>
  <text x="84" y="66" font-size="27" fill="#4b5354" font-family="Arial, sans-serif">${esc(line2)}</text>`
    : `<text x="84" y="51" font-size="27" font-weight="700" fill="#4b5354" font-family="Arial, sans-serif">${esc(line1)}</text>`}
</svg>`;

console.log("Seeding Tarragona…");

db.exec("DELETE FROM trains; DELETE FROM train_types; DELETE FROM operators;");

const STATION = "Tarragona";
setConfig({ station_name: STATION, mode: "departures", displayMode: "multiple", showDestinationIcon: true });
const first = stations.list()[0];
if (first) stations.update(first.id, { name: STATION, short: STATION });
else stations.create({ name: STATION, short: STATION });
const stationId = stations.list()[0].id;

operators.create({ name: "Renfe", logo_url: writeOperatorLogo("Renfe") });
const renfeId = operators.list().find((o) => o.name === "Renfe").id;

// Líneas de Regional Exprés + Regional sin línea
const rexLogo = saveSvg("tgn-product-rexpres", productLogo("Regional", "Exprés", "#f08a24"));
const regLogo = saveSvg("tgn-product-regional", productLogo("REGIONAL", null, "#8b5fa8"));
const LINES = {
  R14: { color: "#7b5ea7", logo: rexLogo },
  R15: { color: "#9a8a6e", logo: rexLogo },
  R16: { color: "#b5121b", logo: rexLogo },
  R17: { color: "#f08a24", logo: rexLogo },
  RT1: { color: "#1f9e9a", logo: regLogo },
  RT2: { color: "#d6337a", logo: regLogo },
};
for (const [code, l] of Object.entries(LINES)) {
  trainTypes.create({
    code,
    name: l.logo === rexLogo ? "Regional Exprés" : "Regional",
    color: l.color,
    logo_url: l.logo,
    destination_icon_url: saveSvg(`tgn-line-${code.toLowerCase()}`, lineBadge(code, l.color)),
  });
}
trainTypes.create({ code: "REG", name: "Regional", color: "#8b5fa8", logo_url: regLogo, destination_icon_url: saveSvg("tgn-line-reg", lineBadge("REG", "#8b5fa8")) });
const typeId = (code) => trainTypes.list().find((t) => t.code === code)?.id;

// ── Foto del panel: 30 primeras salidas (fixtures/tarragona-snapshot.json) ──
const snapshot = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures", "tarragona-snapshot.json"), "utf8"),
);
const toDate = (s) => new Date(s.replace(" ", "T") + ":00");
const snapshotAt = toDate(snapshot.snapshot);
const now = new Date();
const fmt = (offsetMin) => {
  const d = new Date(now.getTime() + offsetMin * 60_000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

for (const t of snapshot.trains) {
  // Mismo intervalo respecto a "ahora" que tenía respecto a la foto.
  const off = Math.round((toDate(t.departure) - snapshotAt) / 60_000);
  // En la foto de ADIF algunos aparecen como producto "REGIONAL": pertenecen a la
  // R16 (Barcelona–València, números 180xx) o a la R15 (Barcelona–Zaragoza, 150xx/175xx).
  const regionalLine = t.destination === "València Estació del Nord" || t.number.startsWith("180") ? "R16" : "R15";
  const snapshotLine = t.line === "REG" ? regionalLine : t.line;
  const line = typeId(snapshotLine) ? snapshotLine : "REG";
  createTrain({
    number: t.number,
    operator_id: renfeId,
    train_type_id: typeId(line),
    station_id: stationId,
    origin: STATION,
    destination: t.destination,
    stops: t.stops,
    scheduled_time: fmt(off),
    expected_time: fmt(off + (t.delay || 0)),
    platform: t.platform || "-",
    sector: "-",
    status: t.cancelled ? "Cancelled" : t.delay ? "Delayed" : "Scheduled",
    observations: t.observations || "",
    icon_mode: "destination",
  });
}

console.log(`Seed Tarragona completo — ${snapshot.trains.length} trenes.`);
