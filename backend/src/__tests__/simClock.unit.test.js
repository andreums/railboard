import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";
import { clockPatch, clockControl, displayNow, fakeSecondsOfDay, isRunning, needsAnchor, normalizeFakeTime } from "../services/simClock.js";

const T0 = new Date(2026, 11, 18, 16, 30, 0, 0).getTime(); // hora real: 16:30
const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const fake = (time, step = "1", at = T0) => ({
  clockMode: "fake",
  clockFakeTime: time,
  clockFakeStepSeconds: step,
  clockFakeAnchor: `${at}@${normalizeFakeTime(time)}@${Number(step)}@${normalizeFakeTime(time)}`,
});

describe("reloj ficticio", () => {
  it("cuenta desde la hora fijada, no desde la real", () => {
    const c = fake("00:00:00");
    expect(hhmm(displayNow(c, T0))).toBe("00:00");
    expect(hhmm(displayNow(c, T0 + 11 * 3600_000))).toBe("11:00");
  });

  it("aplica el avance (segundos simulados por segundo real)", () => {
    const c = fake("11:00:00", "15");
    expect(hhmm(displayNow(c, T0 + 4 * 60_000))).toBe("12:00"); // 4 min reales × 15
  });

  it("da la vuelta a medianoche", () => {
    expect(hhmm(displayNow(fake("23:58:00"), T0 + 5 * 60_000))).toBe("00:03");
  });

  it("con reloj del sistema devuelve la hora real", () => {
    expect(displayNow({ clockMode: "real" }, T0).getTime()).toBe(T0);
  });

  it("un ancla de otra hora o avance no vale", () => {
    expect(needsAnchor({ ...fake("10:00:00"), clockFakeTime: "11:00:00" })).toBe(true);
    expect(needsAnchor({ ...fake("10:00:00"), clockFakeStepSeconds: "5" })).toBe(true);
    expect(needsAnchor(fake("10:00"))).toBe(false);
    // Anclas antiguas de tres campos: siguen valiendo.
    expect(needsAnchor({ clockMode: "fake", clockFakeTime: "10:00:00", clockFakeStepSeconds: "1", clockFakeAnchor: `${T0}@10:00:00@1` })).toBe(false);
  });
});

describe("clockPatch", () => {
  it("al pasar a ficticio queda parado en la hora fijada (no cuenta mientras se abren los paneles)", () => {
    const out = clockPatch({ clockMode: "real" }, { clockMode: "fake", clockFakeTime: "00:00" }, T0);
    expect(out.clockFakeTime).toBe("00:00:00");
    expect(out.clockFakeAnchor).toBe(`${T0}@00:00:00@1@00:00:00@pause`);
    const c = { clockMode: "fake", clockFakeTime: "00:00:00", ...out };
    expect(isRunning(c)).toBe(false);
    expect(hhmm(displayNow(c, T0 + 9 * 60_000))).toBe("00:00");
  });

  it("no toca el reloj al guardar otros campos (aunque se reenvíe toda la configuración)", () => {
    const current = fake("00:00:00");
    const out = clockPatch(current, { ...current, footerText: "hola", clockFakeAnchor: "999@00:00:00@1@00:00:00" }, T0 + 60_000);
    expect(out.clockFakeAnchor).toBeUndefined();
    expect(out.footerText).toBe("hola");
  });

  it("al cambiar la hora vuelve a arrancar desde ella", () => {
    const out = clockPatch(fake("00:00:00"), { clockFakeTime: "11:00:00" }, T0 + 60_000);
    expect(out.clockFakeAnchor).toBe(`${T0 + 60_000}@11:00:00@1@11:00:00@pause`);
  });

  it("al cambiar solo el avance sigue desde la hora que marca, sin tocar la hora fijada", () => {
    const current = fake("11:00:00");
    const out = clockPatch(current, { clockFakeStepSeconds: "10" }, T0 + 10 * 60_000);
    expect(out.clockFakeTime).toBeUndefined();
    const next = { ...current, ...out };
    expect(hhmm(displayNow(next, T0 + 11 * 60_000))).toBe("11:20");
    // Un guardado posterior con la misma hora fijada no hace saltar el reloj.
    expect(clockPatch(next, { ...next, footerText: "x" }, T0 + 12 * 60_000).clockFakeAnchor).toBeUndefined();
    // «Reiniciar» vuelve a la hora fijada, no a la del cambio de avance.
    const restarted = { ...next, ...clockPatch(next, { clockFakeRestart: true }, T0 + 13 * 60_000) };
    expect(hhmm(displayNow(restarted, T0 + 13 * 60_000))).toBe("11:00");
  });

  it("clockFakeRestart vuelve a la hora fijada", () => {
    const out = clockPatch(fake("11:00:00"), { clockFakeRestart: true }, T0 + 3600_000);
    expect(out.clockFakeRestart).toBeUndefined();
    expect(fakeSecondsOfDay({ clockMode: "fake", clockFakeTime: "11:00:00", ...out }, T0 + 3600_000)).toBe(11 * 3600);
  });
});

describe("mando del reloj (Iniciar / Pausar / Reiniciar)", () => {
  const set = (time = "00:00:00", step = "1") => ({ clockMode: "fake", clockFakeTime: time, clockFakeStepSeconds: step });

  it("parado, la hora no cambia con el tiempo", () => {
    const c = { ...set(), ...clockControl("pause", { reference: null, time: "00:00:00" }, T0) };
    expect(fakeSecondsOfDay(c, T0)).toBe(0);
    expect(fakeSecondsOfDay(c, T0 + 3600_000)).toBe(0);
  });

  it("Iniciar cuenta desde la hora que marcaba", () => {
    const paused = { ...set(), ...clockControl("restart", { reference: null, time: "00:00:00" }, T0) };
    const running = { ...paused, ...clockControl("start", { reference: paused }, T0 + 5 * 60_000) };
    expect(isRunning(running)).toBe(true);
    expect(hhmm(displayNow(running, T0 + 5 * 60_000))).toBe("00:00");
    expect(hhmm(displayNow(running, T0 + 7 * 60_000))).toBe("00:02");
  });

  it("Pausar lo deja en la hora que marca y Reiniciar vuelve a la fijada, parado", () => {
    const running = { ...set("10:00:00"), ...clockControl("start", { reference: null, time: "10:00:00" }, T0) };
    const paused = { ...running, ...clockControl("pause", { reference: running }, T0 + 30 * 60_000) };
    expect(isRunning(paused)).toBe(false);
    expect(hhmm(displayNow(paused, T0 + 90 * 60_000))).toBe("10:30");
    const again = { ...paused, ...clockControl("start", { reference: paused }, T0 + 90 * 60_000) };
    expect(hhmm(displayNow(again, T0 + 95 * 60_000))).toBe("10:35");
    const restarted = { ...again, ...clockControl("restart", { reference: again }, T0 + 100 * 60_000) };
    expect(isRunning(restarted)).toBe(false);
    expect(hhmm(displayNow(restarted, T0 + 200 * 60_000))).toBe("10:00");
  });

  it("con avance x10, Iniciar respeta el avance", () => {
    const c = { ...set("17:00:00", "10"), ...clockControl("start", { reference: null, time: "17:00:00", step: "10" }, T0) };
    expect(hhmm(displayNow(c, T0 + 6 * 60_000))).toBe("18:00");
  });

  it("un ancla antigua (sin estado) sigue en marcha tras actualizar", () => {
    expect(isRunning(fake("00:00:00"))).toBe(true);
  });
});

describe("configuración guardada y retirada de trenes", () => {
  let dbPath;
  let dbModule;
  let autoDepart;

  beforeAll(async () => {
    vi.resetModules();
    dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-clock-")), "test.db");
    process.env.DB_PATH = dbPath;
    dbModule = await import("../db.js");
    autoDepart = await import("../services/autoDepart.js");
  });

  afterAll(() => {
    delete process.env.DB_PATH;
    for (const f of [dbPath, dbPath + "-wal", dbPath + "-shm"]) try { fs.unlinkSync(f); } catch { /* ignore */ }
  });

  it("el display guarda el ancla y un guardado posterior no la mueve", () => {
    const { stations, setStationDisplayConfig, getStationDisplayConfig } = dbModule;
    const sid = stations.list()[0].id;
    const saved = setStationDisplayConfig(sid, { clockMode: "fake", clockFakeTime: "00:00:00", clockFakeStepSeconds: "1" });
    expect(saved.clockFakeAnchor).toMatch(/^\d+@00:00:00@1@00:00:00@pause$/);
    const again = setStationDisplayConfig(sid, { ...saved, footerText: "x" });
    expect(again.clockFakeAnchor).toBe(saved.clockFakeAnchor);
    expect(getStationDisplayConfig(sid).clockFakeAnchor).toBe(saved.clockFakeAnchor);
  });

  it("retira el tren de las 11:00 cuando el reloj ficticio pasa de las 11:00, no por la hora real", () => {
    const { stations, setStationDisplayConfig, getStationDisplayConfig, setStationClock, createTrain, getTrain } = dbModule;
    const sid = stations.list()[0].id;
    const start = Date.now();
    setStationDisplayConfig(sid, { clockMode: "fake", clockFakeTime: "10:58:00", clockFakeStepSeconds: "1" });
    // Parado no retira nada aunque pase el tiempo real.
    autoDepart.departDueTrains(new Date(start + 60 * 60_000));
    setStationClock(sid, clockControl("start", { reference: getStationDisplayConfig(sid) }, start));
    const t = createTrain({
      number: "90", origin: "Sarrión", destination: "Jérica-Viver", stops: [],
      scheduled_time: "11:00", expected_time: "11:00", station_id: sid,
    });
    autoDepart.departDueTrains(new Date(start));
    expect(getTrain(t.id).status).toBe("Scheduled");
    autoDepart.departDueTrains(new Date(start + 4 * 60_000)); // 11:02 simuladas
    expect(getTrain(t.id).status).toBe("Departed");
  });
});

describe("arranque con un reloj ficticio guardado antes de existir el ancla", () => {
  it("carga db.js sin fallar y fija el ancla (fallo real en producción)", async () => {
    vi.resetModules();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "railboard-legacy-"));
    const dbPath = path.join(dir, "legacy.db");
    const Database = (await import("better-sqlite3")).default;
    const legacy = new Database(dbPath);
    legacy.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    legacy.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run("clockMode", "fake");
    legacy.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run("clockFakeTime", "00:00:00");
    legacy.close();
    process.env.DB_PATH = dbPath;
    try {
      const mod = await import("../db.js");
      expect(mod.getConfig().clockFakeAnchor).toMatch(/^\d+@00:00:00@1@00:00:00@pause$/);
    } finally {
      delete process.env.DB_PATH;
      for (const f of [dbPath, dbPath + "-wal", dbPath + "-shm"]) try { fs.unlinkSync(f); } catch { /* ignore */ }
    }
  });
});
