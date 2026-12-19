import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";

let appModule, dbModule;
const AUTH = { user: "admin", pass: "railboard" };
const encode = (u, p) => Buffer.from(`${u}:${p}`).toString("base64");
const authHeader = `Basic ${encode(AUTH.user, AUTH.pass)}`;

beforeAll(async () => {
  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-test-")), "test.db");
  process.env.DB_PATH = dbPath;

  dbModule = await import("../db.js");

  // Create some seed data
  dbModule.operators.create({ name: "Renfe" });
  dbModule.trainTypes.create({ code: "AVE", name: "Alta Velocidad", color: "#7c1d2e" });
  dbModule.places.create({ name: "Madrid" });
  dbModule.places.create({ name: "Barcelona" });

  // Need to import after DB is set up since express app references it
  // We can't re-import express easily, so let's test via supertest directly
});

afterAll(() => {
  delete process.env.DB_PATH;
});

describe("Express app", () => {
  let app;
  let request;

  beforeAll(async () => {
    const express = (await import("express")).default;
    const cors = (await import("cors")).default;
    const helmet = (await import("helmet")).default;
    const rateLimit = (await import("express-rate-limit")).default;
    const routes = (await import("../routes.js")).default;
    // Como en el arranque real: migraciones + usuario inicial del panel.
    const { runMigrations } = await import("../migrations.js");
    const { db: migrationDb } = await import("../db.js");
    const { ensureBootstrapAdmin } = await import("../services/users.js");
    runMigrations(migrationDb);
    ensureBootstrapAdmin();

    app = express();
    app.use(helmet());
    app.use(cors({ origin: "http://test.local", methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] }));

    const limiter = rateLimit({ windowMs: 60 * 1000, max: 1000 });
    app.use("/api", limiter);
    app.use(express.json({ limit: "1mb" }));
    app.use("/api", routes);
    app.get("/health", (_req, res) => res.json({ ok: true }));
    app.use((err, _req, res, _next) => {
      res.status(err.status || 500).json({ error: err.message || "Error interno" });
    });

    request = (await import("supertest")).default(app);
  });

  it("GET /health returns ok", async () => {
    const res = await request.get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("has helmet security headers", async () => {
    const res = await request.get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(res.headers["strict-transport-security"]).toBeDefined();
    expect(res.headers["content-security-policy"]).toBeDefined();
  });

  it("has CORS headers", async () => {
    const res = await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1");
    expect(res.headers["access-control-allow-origin"]).toBe("http://test.local");
  });

  // ── Public read endpoints ──

  it("GET /api/trains returns array", async () => {
    const res = await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it("GET /api/config returns config", async () => {
    const res = await request.get("/api/config");
    expect(res.status).toBe(200);
    expect(res.body.station_name).toBeDefined();
  });

  it("GET /api/operators returns array", async () => {
    const res = await request.get("/api/operators");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });

  it("GET /api/train-types returns array", async () => {
    const res = await request.get("/api/train-types");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });

  it("GET /api/places returns array", async () => {
    const res = await request.get("/api/places");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
  });

  // ── Auth protection ──

  it("POST /api/trains without auth returns 401", async () => {
    const res = await request.post("/api/trains").send({ number: "123" });
    expect(res.status).toBe(401);
  });

  it("PUT /api/config without auth returns 401", async () => {
    const res = await request.put("/api/config").send({ station_name: "X" });
    expect(res.status).toBe(401);
  });

  it("DELETE /api/trains without auth returns 401", async () => {
    const res = await request.delete("/api/trains");
    expect(res.status).toBe(401);
  });

  it("POST /seed-trains without auth returns 401", async () => {
    const res = await request.post("/api/seed-trains");
    expect(res.status).toBe(401);
  });

  // ── Authenticated write endpoints ──

  it("POST /api/trains with auth creates train", async () => {
    const res = await request
      .post("/api/trains")
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .send({
        number: "99999",
        origin: "Madrid",
        destination: "Barcelona",
        scheduled_time: "12:00",
        expected_time: "12:00",
      });
    expect(res.status).toBe(201);
    expect(res.body.number).toBe("99999");
    expect(res.body.id).toBeGreaterThan(0);
  });

  it("PUT /api/trains/:id with auth updates train", async () => {
    const list = (await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    const train = list.find((t) => t.number === "99999");
    expect(train).toBeDefined();

    const res = await request
      .put(`/api/trains/${train.id}`)
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .send({ status: "Delayed", platform: "5" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("Delayed");
    expect(res.body.platform).toBe("5");
  });

  it("PATCH /api/trains/:id/status with auth", async () => {
    const list = (await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    const train = list[list.length - 1];

    const res = await request
      .patch(`/api/trains/${train.id}/status`)
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .send({ status: "Cancelled" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("Cancelled");
  });

  it("PATCH /api/trains/:id/delay with auth", async () => {
    const list = (await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    const train = list[list.length - 1];
    const origExpected = train.expected_time;

    const res = await request
      .patch(`/api/trains/${train.id}/delay`)
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .send({ minutes: 10 });
    expect(res.status).toBe(200);
    expect(res.body.expected_time).not.toBe(origExpected);
  });

  it("DELETE /api/trains with auth and X-Confirm clears all", async () => {
    const res = await request
      .delete("/api/trains")
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .set("X-Confirm", "yes");
    expect(res.status).toBe(204);

    const list = await request.get("/api/trains").set("Authorization", authHeader).set("X-Organization-Id", "1");
    expect(list.body).toHaveLength(0);
  });

  it("DELETE /api/trains with auth but without X-Confirm returns 400", async () => {
    const res = await request
      .delete("/api/trains")
      .set("Authorization", authHeader).set("X-Organization-Id", "1");
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("X-Confirm");
  });

  // ── Mando del reloj de maqueta ──

  it("POST /api/clock/control: iniciar, pausar y reiniciar todos los displays con reloj ficticio", async () => {
    const auth = (r) => r.set("Authorization", authHeader).set("X-Organization-Id", "1");
    // POST /api/stations devuelve la lista entera: se buscan por nombre.
    const make = async (name) => ({ body: (await auth(request.post("/api/stations")).send({ name })).body.find((st) => st.name === name) });
    const created = await make("Reloj A");
    const other = await make("Reloj B");
    const real = await make("Reloj C");
    for (const st of [created.body, other.body]) {
      await auth(request.put(`/api/stations/${st.id}/config`)).send({ clockMode: "fake", clockFakeTime: "00:00:00", clockFakeStepSeconds: "1" });
    }
    await auth(request.put(`/api/stations/${real.body.id}/config`)).send({ clockMode: "real" });
    const tr = await auth(request.post("/api/trains")).send({ number: "90", origin: "X", destination: "Y", stops: [], scheduled_time: "00:01", expected_time: "00:01", station_id: other.body.id });

    const start = await auth(request.post("/api/clock/control")).send({ action: "start", stationId: created.body.id });
    expect(start.status).toBe(200);
    expect(start.body.clockFakeAnchor).toMatch(/@run$/);
    expect(start.body.displays).toEqual(expect.arrayContaining(["Reloj A", "Reloj B"]));
    expect(start.body.displays).not.toContain("Reloj C");
    const a = (await auth(request.get(`/api/stations/${created.body.id}/config`))).body;
    const b = (await auth(request.get(`/api/stations/${other.body.id}/config`))).body;
    expect(a.clockFakeAnchor).toBe(start.body.clockFakeAnchor);
    expect(b.clockFakeAnchor).toBe(start.body.clockFakeAnchor);
    expect((await auth(request.get(`/api/stations/${real.body.id}/config`))).body.clockMode).toBe("real");

    await auth(request.put(`/api/trains/${tr.body.id}`)).send({ status: "Departed" });
    const restart = await auth(request.post("/api/clock/control")).send({ action: "restart", stationId: created.body.id });
    expect(restart.body.clockFakeAnchor).toMatch(/@00:00:00@1@00:00:00@pause$/);
    expect(restart.body.reactivated).toBeGreaterThanOrEqual(1);
    const back = await auth(request.get("/api/trains"));
    expect(back.body.find((t) => t.id === tr.body.id).status).toBe("Scheduled");

    expect((await auth(request.post("/api/clock/control")).send({ action: "boom" })).status).toBe(400);
  });

  // ── Importar horarios (CSV) ──

  it("POST /api/trains/import: vista previa, falta de estaciones y alta de trenes", async () => {
    const csv = [
      "ciclo;sentido;numero_cv;tipo_material;origen;destino;estacion;orden_parada;minuto;hora",
      "1;ida;90;AVE;Sarrión;Jérica-Viver;Sarrión;1;0;11:00",
      "1;ida;90;AVE;Sarrión;Jérica-Viver;Masamagrell;2;2;11:02",
      "1;ida;90;AVE;Sarrión;Jérica-Viver;Jérica-Viver;3;4;11:04",
    ].join("\n");
    const post = (body) => request.post("/api/trains/import")
      .set("Authorization", authHeader).set("X-Organization-Id", "1").send(body);

    const preview = await post({ csv, dryRun: true });
    expect(preview.status).toBe(200);
    // Las estaciones nuevas se crean como Solari mixto: entra también la llegada al destino.
    expect(preview.body).toMatchObject({ dryRun: true, trains: 3, skippedTerminus: 0 });
    expect(preview.body.missingStations).toEqual(["Sarrión", "Masamagrell", "Jérica-Viver"]);

    const refused = await post({ csv });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/No existen/);

    const done = await post({ csv, createStations: true });
    expect(done.status).toBe(200);
    expect(done.body.imported).toBe(3);

    const stations = (await request.get("/api/stations").set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    const sarrion = stations.find((s) => s.name === "Sarrión");
    const trains = (await request.get(`/api/trains?station_id=${sarrion.id}`).set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    expect(trains).toHaveLength(1);
    expect(trains[0]).toMatchObject({ number: "90", scheduled_time: "11:00", destination: "Jérica-Viver", stops: ["Masamagrell"], type_code: "AVE" });
    const jerica = stations.find((s) => s.name === "Jérica-Viver");
    const cfg = (await request.get(`/api/stations/${jerica.id}/config`).set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    expect(cfg).toMatchObject({ displayStyle: "solari_largo", mode: "mixed", solariTrainCards: "number" });
    const arrivals = (await request.get(`/api/trains?station_id=${jerica.id}`).set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    expect(arrivals[0]).toMatchObject({ scheduled_time: "11:04", origin: "Sarrión", destination: "Jérica-Viver", stops: ["Masamagrell"] });

    // Reemplazar no duplica.
    const again = await post({ csv, replace: true });
    expect(again.body.imported).toBe(3);
    const after = (await request.get(`/api/trains?station_id=${sarrion.id}`).set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    expect(after).toHaveLength(1);

    // Un material sin tipo de tren: se crea el tipo y el tren lo lleva (no sale «TREN»).
    const br = csv.replace(/;AVE;/g, ";BR110;");
    expect((await post({ csv: br, dryRun: true })).body.unknownTypes).toEqual(["BR110"]);
    const withType = await post({ csv: br, replace: true });
    expect(withType.body.createdTypes).toEqual(["BR110"]);
    expect(withType.body.unknownTypes).toEqual([]);
    const typed = (await request.get(`/api/trains?station_id=${sarrion.id}`).set("Authorization", authHeader).set("X-Organization-Id", "1")).body;
    expect(typed[0]).toMatchObject({ type_code: "BR110", observations: "CV 90" });
  });

  // ── Config ──

  it("PUT /api/config with auth updates config", async () => {
    const res = await request
      .put("/api/config")
      .set("Authorization", authHeader).set("X-Organization-Id", "1")
      .send({ station_name: "TEST STATION", mode: "arrivals" });
    expect(res.status).toBe(200);
    expect(res.body.station_name).toBe("TEST STATION");
    expect(res.body.mode).toBe("arrivals");
  });
});
