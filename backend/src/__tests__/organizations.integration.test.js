import { describe, it, expect, beforeAll } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";

let request;
let routesModule;
let usersModule;
let orgModule;

const basic = (u, p) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;
const ADMIN = basic("admin", "adminpass1");
let orgA;
let orgB;
let stationA;

beforeAll(async () => {
  process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-orgs-")), "test.db");
  process.env.ADMIN_PASSWORD = "adminpass1";
  const express = (await import("express")).default;
  const { runMigrations } = await import("../migrations.js");
  const { db } = await import("../db.js");
  usersModule = await import("../services/users.js");
  orgModule = await import("../services/organizations.js");
  runMigrations(db);
  usersModule.ensureBootstrapAdmin();
  orgModule.ensureOrganizationData();
  routesModule = (await import("../routes.js")).default;
  const app = express();
  app.use(express.json());
  app.use("/admin", routesModule);
  app.use("/api", routesModule);
  request = (await import("supertest")).default(app);

  orgA = orgModule.getDefaultOrganization();
  orgB = orgModule.createOrganization("Organización B");
  // Usuarios de prueba: editor y viewer en A, editor en B
  usersModule.createUser({ username: "edita", password: "edita12345" });
  usersModule.createUser({ username: "mira", password: "mira12345" });
  usersModule.createUser({ username: "otra", password: "otra12345" });
  const u = (name) => usersModule.findUserRowByName(name).id;
  orgModule.setMembership(orgA.id, u("edita"), "editor");
  orgModule.setMembership(orgA.id, u("mira"), "viewer");
  orgModule.setMembership(orgB.id, u("otra"), "editor");
  usersModule.clearCredentialCache();

  const created = await request.post("/admin/stations").set("Authorization", ADMIN)
    .set("X-Organization-Id", String(orgA.id)).send({ name: "Madrid Atocha", short: "MAD" });
  expect(created.status).toBe(201);
  stationA = created.body.find((s) => s.name === "Madrid Atocha");
});

describe("displays con identificador UUID", () => {
  it("cada display tiene un UUID v4 público", () => {
    expect(stationA.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("el tablero público responde por UUID", async () => {
    const res = await request.get(`/admin/stations/${stationA.uuid}/board`);
    expect(res.status).toBe(200);
  });

  it("la configuración se lee por UUID", async () => {
    const res = await request.get(`/admin/stations/${stationA.uuid}/config`);
    expect(res.status).toBe(200);
  });
});

describe("aislamiento entre organizaciones", () => {
  const as = (user, pass) => basic(user, pass);

  it("el administrador de plataforma ve todas las organizaciones en el selector y entra en ellas sin ser miembro", async () => {
    const check = await request.get("/admin/auth/check").set("Authorization", ADMIN).set("X-Requested-With", "railboard");
    const ids = check.body.memberships.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining([orgA.id, orgB.id]));
    expect(check.body.memberships.every((m) => m.role)).toBe(true);
    const inB = await request.get("/admin/stations").set("Authorization", ADMIN)
      .set("X-Requested-With", "railboard").set("X-Organization-Id", String(orgB.id));
    expect(inB.status).toBe(200);
    // una organización inexistente sigue sin ser accesible
    const none = await request.get("/admin/stations").set("Authorization", ADMIN)
      .set("X-Requested-With", "railboard").set("X-Organization-Id", "99999");
    expect(none.status).toBe(403);
  });

  it("un usuario normal sigue viendo solo sus organizaciones y no entra en las demás", async () => {
    const OTRA = basic("otra", "otra12345");
    const check = await request.get("/admin/auth/check").set("Authorization", OTRA).set("X-Requested-With", "railboard");
    expect(check.body.memberships.map((m) => m.id)).toEqual([orgB.id]);
    const inA = await request.get("/admin/stations").set("Authorization", OTRA)
      .set("X-Requested-With", "railboard").set("X-Organization-Id", String(orgA.id));
    expect(inA.status).toBe(403);
  });

  it("una organización no ve los displays de otra", async () => {
    const res = await request.get("/admin/displays")
      .set("Authorization", as("otra", "otra12345")).set("X-Organization-Id", String(orgB.id));
    expect(res.status).toBe(200);
    expect(res.body.find((d) => d.station.uuid === stationA.uuid)).toBeUndefined();
  });

  it("un miembro de B no puede editar un display de A (404, no filtra existencia)", async () => {
    const res = await request.put(`/admin/stations/${stationA.uuid}`)
      .set("Authorization", as("otra", "otra12345")).set("X-Organization-Id", String(orgB.id))
      .send({ name: "Hackeado" });
    expect(res.status).toBe(404);
  });

  it("el id numérico de un display de A tampoco le sirve a B", async () => {
    const res = await request.put(`/admin/stations/${stationA.id}`)
      .set("Authorization", as("otra", "otra12345")).set("X-Organization-Id", String(orgB.id))
      .send({ name: "Hackeado" });
    expect(res.status).toBe(404);
  });

  it("un viewer no puede crear trenes", async () => {
    const res = await request.post("/admin/trains")
      .set("Authorization", as("mira", "mira12345")).set("X-Organization-Id", String(orgA.id))
      .send({ number: "1", origin: "A", destination: "B", scheduled_time: "10:00" });
    expect(res.status).toBe(403);
  });

  it("un editor no puede crear displays (solo admin)", async () => {
    const res = await request.post("/admin/stations")
      .set("Authorization", as("edita", "edita12345")).set("X-Organization-Id", String(orgA.id))
      .send({ name: "Otro display" });
    expect(res.status).toBe(403);
  });

  it("no se puede asignar un tren a un display de otra organización (422)", async () => {
    const { stations } = await import("../db.js");
    const stationB = stations.get(stations.create({ name: "Display de B", organization_id: orgB.id }).lastInsertRowid);
    const res = await request.post("/admin/trains")
      .set("Authorization", as("edita", "edita12345")).set("X-Organization-Id", String(orgA.id))
      .send({ number: "77", origin: "A", destination: "B", scheduled_time: "10:00", station_id: stationB.id });
    expect(res.status).toBe(422);
  });

  it("el editor de A crea un tren en su organización y B no lo ve", async () => {
    const created = await request.post("/admin/trains")
      .set("Authorization", as("edita", "edita12345")).set("X-Organization-Id", String(orgA.id))
      .send({ number: "100", origin: "A", destination: "B", scheduled_time: "10:00", station_id: stationA.id });
    expect(created.status).toBe(201);
    expect(created.body.organization_id).toBe(orgA.id);
    const list = await request.get("/admin/trains")
      .set("Authorization", as("otra", "otra12345")).set("X-Organization-Id", String(orgB.id));
    expect(list.body.find((t) => t.id === created.body.id)).toBeUndefined();
  });

  it("sin membresía en la organización, la petición se rechaza", async () => {
    const res = await request.get("/admin/trains")
      .set("Authorization", as("otra", "otra12345")).set("X-Organization-Id", String(orgA.id));
    expect(res.status).toBe(403);
  });
});

describe("inventario de rutas", () => {
  // Rutas públicas de lectura del panel/displays: no llevan guarda por diseño.
  const PUBLIC = new Set([
    "GET /config", "GET /stations/:id/config", "GET /stations/:stationId/board",
    "GET /operators", "GET /routes", "GET /tts/voices", "GET /tts/speak", "GET /voice/audio/:id",
    "GET /routes/geo", "GET /regions", "GET /train-icons", "GET /train-types", "GET /places",
    "POST /auth/reset", "POST /auth/forgot",
  ]);

  it("toda ruta tiene guarda con nombre o es pública de forma explícita", () => {
    const unclassified = [];
    for (const layer of routesModule.stack) {
      if (!layer.route) continue;
      const path = layer.route.path;
      for (const method of Object.keys(layer.route.methods)) {
        const key = `${method.toUpperCase()} ${path}`;
        const guarded = layer.route.stack.some((h) => typeof h.handle?.policy === "string");
        if (!guarded && !PUBLIC.has(key)) unclassified.push(key);
      }
    }
    expect(unclassified).toEqual([]);
  });
});

describe("crear organización", () => {
  it("el creador queda como owner y la ve en su sesión", async () => {
    const created = await request.post("/admin/organizations").set("Authorization", ADMIN)
      .set("X-Requested-With", "railboard").send({ name: "Con creador" });
    expect(created.status).toBe(201);
    const session = await request.get("/admin/auth/check").set("Authorization", ADMIN);
    const m = session.body.memberships.find((o) => o.id === created.body.id);
    expect(m?.role).toBe("owner");
  });
});

describe("renombrar organización", () => {
  const R = { "X-Requested-With": "railboard" };
  it("PATCH cambia el nombre, responde 200 y deja auditoría", async () => {
    const created = await request.post("/admin/organizations").set("Authorization", ADMIN).set(R)
      .send({ name: "Renombrable" });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const res = await request.patch(`/admin/organizations/${id}`).set("Authorization", ADMIN).set(R)
      .send({ name: "Renombrada" });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Renombrada");

    const log = await request.get("/admin/audit").set("Authorization", ADMIN);
    const entry = log.body.find((e) => e.action === "org.rename" && e.organization_id === id);
    expect(entry).toBeDefined();
    expect(JSON.parse(entry.detail).from).toBe("Renombrable");
  });
});
