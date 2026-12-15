import { describe, it, expect, beforeAll, vi } from "vitest";

const sent = [];
vi.mock("../services/mailer.js", () => ({
  mailConfigured: () => true,
  sendMail: async (msg) => { sent.push(msg); },
}));
import path from "path";
import fs from "fs";
import os from "os";

let request;
let stationUuid;
let stationId;
let orgId;

const basic = (u, p) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;
const ADMIN = basic("admin", "adminpass1");
const R = { "X-Requested-With": "railboard" };

beforeAll(async () => {
  process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-sec-")), "test.db");
  process.env.ADMIN_PASSWORD = "adminpass1";
  const express = (await import("express")).default;
  const { runMigrations } = await import("../migrations.js");
  const { db, stations } = await import("../db.js");
  const users = await import("../services/users.js");
  const orgs = await import("../services/organizations.js");
  runMigrations(db);
  users.ensureBootstrapAdmin();
  orgs.ensureOrganizationData();
  const routes = (await import("../routes.js")).default;
  const railApi = (await import("../railRoutesApi.js")).default;
  const app = express();
  app.use(express.json());
  app.use("/admin", routes);
  app.use("/api", railApi);
  request = (await import("supertest")).default(app);

  const def = orgs.getDefaultOrganization();
  orgId = def.id;
  const created = stations.create({ name: "Display público", organization_id: orgId });
  stationId = created.lastInsertRowid;
  stationUuid = stations.get(stationId).uuid;
});

describe("lecturas públicas solo por UUID", () => {
  it("el tablero público no acepta el id numérico", async () => {
    expect((await request.get(`/api/stations/${stationId}/board`)).status).toBe(404);
  });

  it("el tablero público responde por UUID y no expone el id interno", async () => {
    const res = await request.get(`/api/stations/${stationUuid}/board`);
    expect(res.status).toBe(200);
    expect(res.body.station.id).toBeUndefined();
    expect(res.body.station.uuid).toBe(stationUuid);
  });

  it("la configuración pública no acepta el id numérico", async () => {
    expect((await request.get(`/api/stations/${stationId}/config`)).status).toBe(404);
    expect((await request.get(`/admin/stations/${stationId}/config`)).status).toBe(404);
    expect((await request.get(`/admin/stations/${stationUuid}/config`)).status).toBe(200);
  });

  it("los trenes sin sesión se piden por UUID", async () => {
    expect((await request.get(`/admin/trains?station_id=${stationId}`)).status).toBe(404);
    expect((await request.get(`/admin/trains?station_id=${stationUuid}`)).status).toBe(200);
  });

  it("el listado público de displays no incluye organización ni ids internos", async () => {
    const res = await request.get("/admin/stations");
    expect(res.status).toBe(200);
    for (const s of res.body) {
      expect(s.organization_id).toBeUndefined();
      expect(s.id).toBeUndefined();
    }
  });
});

describe("límite de intentos fallidos", () => {
  it("tras 10 fallos, la pareja IP-usuario queda bloqueada aunque la contraseña sea correcta", async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await request.get("/admin/auth/check").set("Authorization", basic("admin", "mal-intento"));
      expect(res.status).toBe(401);
    }
    const blocked = await request.get("/admin/auth/check").set("Authorization", ADMIN);
    expect(blocked.status).toBe(429);
  });
});

describe("registro de auditoría", () => {
  it("una alta de usuario queda registrada con su actor y sin contraseña", async () => {
    const { clearLoginFailures } = await import("../services/users.js");
    clearLoginFailures(`::ffff:127.0.0.1|admin`);
    const res = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "auditado", password: "auditado123" });
    expect(res.status).toBe(201);
    const log = await request.get("/admin/audit").set("Authorization", ADMIN);
    expect(log.status).toBe(200);
    const entry = log.body.find((e) => e.action === "user.create" && e.target === "auditado");
    expect(entry).toBeDefined();
    expect(entry.actor).toBe("admin");
    expect(JSON.stringify(log.body)).not.toContain("auditado123");
  });
});

describe("correo y restablecimiento de contraseña", () => {
  it("un usuario con correo recibe un enlace que cambia la contraseña una sola vez", async () => {
    const created = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "reseteable", password: "clave-inicial1", email: "Persona@Example.com" });
    expect(created.status).toBe(201);
    expect(created.body.email).toBe("persona@example.com");
    const id = created.body.id;

    const sentRes = await request.post(`/admin/users/${id}/reset-password`).set("Authorization", ADMIN).set(R);
    expect(sentRes.status).toBe(200);
    const mail = sent.at(-1);
    expect(mail.to).toBe("persona@example.com");
    const token = decodeURIComponent(mail.text.match(/token=([^\s]+)/)[1]);

    const used = await request.post("/admin/auth/reset").set(R).send({ token, password: "clave-nueva123" });
    expect(used.status).toBe(200);
    const oldLogin = await request.get("/admin/auth/check").set("Authorization", basic("reseteable", "clave-inicial1"));
    expect(oldLogin.status).toBe(401);
    const newLogin = await request.get("/admin/auth/check").set("Authorization", basic("reseteable", "clave-nueva123"));
    expect(newLogin.status).toBe(200);

    const reused = await request.post("/admin/auth/reset").set(R).send({ token, password: "otra-clave123" });
    expect(reused.status).toBe(400);
  });

  it("sin correo no se puede enviar el restablecimiento", async () => {
    const created = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "sincorreo", password: "clave-inicial1" });
    const res = await request.post(`/admin/users/${created.body.id}/reset-password`).set("Authorization", ADMIN).set(R);
    expect(res.status).toBe(409);
  });

  it("un correo mal formado se rechaza", async () => {
    const res = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "correomal", password: "clave-inicial1", email: "no-es-correo" });
    expect(res.status).toBe(400);
  });
});

describe("olvidé mi contraseña e invitación", () => {
  it("responde igual exista o no la cuenta y solo envía si existe", async () => {
    await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "olvidadizo", password: "clave-inicial1", email: "olvido@example.com" });
    const before = sent.length;

    const unknown = await request.post("/admin/auth/forgot").set(R).send({ identifier: "no-existe@example.com" });
    expect(unknown.status).toBe(200);
    expect(sent.length).toBe(before);

    const known = await request.post("/admin/auth/forgot").set(R).send({ identifier: "olvido@example.com" });
    expect(known.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1).to).toBe("olvido@example.com");
  });

  it("limita a 3 correos por usuario", async () => {
    const before = sent.length;
    for (let i = 0; i < 6; i += 1) {
      await request.post("/admin/auth/forgot").set(R).send({ identifier: "olvidadizo" });
    }
    expect(sent.length - before).toBeLessThanOrEqual(2); // ya hubo 1 envío antes en este usuario
  });

  it("al crear un usuario con sendInvite se envía la invitación", async () => {
    const before = sent.length;
    const res = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "invitado", password: "clave-inicial1", email: "invitado@example.com", sendInvite: true });
    expect(res.status).toBe(201);
    expect(res.body.invite).toBe("sent");
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1).subject).toMatch(/alta/i);
  });
});

describe("gestión de usuarios: renombrar, último acceso y organizaciones", () => {
  it("renombra a otro usuario, rechaza duplicados y no deja renombrarse a uno mismo", async () => {
    const a = await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "nombre-viejo", password: "clave-inicial1" });
    await request.post("/admin/users").set("Authorization", ADMIN).set(R)
      .send({ username: "ocupado", password: "clave-inicial1" });

    const ok = await request.patch(`/admin/users/${a.body.id}`).set("Authorization", ADMIN).set(R).send({ username: "nombre-nuevo" });
    expect(ok.status).toBe(200);
    expect(ok.body.username).toBe("nombre-nuevo");

    const dup = await request.patch(`/admin/users/${a.body.id}`).set("Authorization", ADMIN).set(R).send({ username: "OCUPADO" });
    expect(dup.status).toBe(409);

    const bad = await request.patch(`/admin/users/${a.body.id}`).set("Authorization", ADMIN).set(R).send({ username: "x" });
    expect(bad.status).toBe(400);

    const me = await request.get("/admin/auth/check").set("Authorization", ADMIN);
    const self = await request.patch(`/admin/users/${me.body.user.id}`).set("Authorization", ADMIN).set(R).send({ username: "otro-admin" });
    expect(self.status).toBe(409);
  });

  it("la lista incluye organizaciones y el último acceso", async () => {
    const { clearLoginFailures, clearCredentialCache } = await import("../services/users.js");
    clearLoginFailures(`::ffff:127.0.0.1|admin`);
    clearCredentialCache();
    const list = await request.get("/admin/users").set("Authorization", ADMIN);
    expect(list.status).toBe(200);
    const admin = list.body.find((u) => u.username === "admin");
    expect(admin.last_login_at).toBeTruthy();
    expect(admin.organizations.length).toBeGreaterThan(0);
    expect(admin.organizations[0]).toHaveProperty("role");
    const fresh = list.body.find((u) => u.username === "nombre-nuevo");
    expect(fresh.last_login_at).toBeNull();
    expect(fresh.organizations).toEqual([]);
  });
});

describe("configuración de megafonía automática por display", () => {
  it("se guarda, se normaliza y se lee por UUID", async () => {
    const off = await request.get(`/admin/stations/${stationUuid}/config`);
    expect(off.body.autoAnnounce).toBe(false);
    expect(off.body.autoAnnounceEvents).toEqual(["pre_departure", "ready_to_depart", "imminent_departure", "arriving", "delay", "cancelled", "platform_change"]);

    const put = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ autoAnnounce: true, autoAnnounceEvents: ["ready_to_depart", "delay", "cancelled", "inventado"] });
    expect(put.status).toBe(200);
    expect(put.body.autoAnnounce).toBe(true);
    expect(put.body.autoAnnounceEvents).toEqual(["ready_to_depart", "delay", "cancelled"]);

    const pub = await request.get(`/api/stations/${stationUuid}/config`);
    expect(pub.body.autoAnnounce).toBe(true);
  });

  it("avisos aleatorios: valores por defecto y normalización", async () => {
    const def = await request.get(`/admin/stations/${stationUuid}/config`);
    expect(def.body.randomAnnounce).toBe(false);
    expect(def.body.randomAnnounceMinutes).toBe(10);
    expect(def.body.randomAnnounceScopes).toEqual(["platform", "station"]);

    const put = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ randomAnnounce: true, randomAnnounceMinutes: 9999, randomAnnounceScopes: ["station", "otro"] });
    expect(put.status).toBe(200);
    expect(put.body.randomAnnounce).toBe(true);
    expect(put.body.randomAnnounceMinutes).toBe(120);
    expect(put.body.randomAnnounceScopes).toEqual(["station"]);

    const low = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ randomAnnounceMinutes: "basura", randomAnnounceScopes: "no-json" });
    expect(low.body.randomAnnounceMinutes).toBe(10);
    expect(low.body.randomAnnounceScopes).toEqual(["platform", "station"]);

    const none = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ randomAnnounceScopes: [] });
    expect(none.body.randomAnnounceScopes).toEqual([]);
  });

  it("textos de avisos aleatorios: se guardan limpios y se descartan los inválidos", async () => {
    const put = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ randomAnnounceTexts: {
        custom: [
          { id: "custom-a", scope: "works", text: { es: "  Obras   en el vestíbulo. ", xx: "no" } },
          { id: "custom-a", scope: "works", text: { es: "repetido" } },
          { id: "mal id!", scope: "station", text: { es: "id inválido" } },
          { id: "custom-b", scope: "otro", text: { ca: "Avís propi." } },
          { id: "custom-c", scope: "station", text: {} },
        ],
        edits: { "yellow-line": { text: { es: "Detrás de la línea amarilla." } }, gap: { off: true }, nada: {} },
      } });
    expect(put.status).toBe(200);
    expect(put.body.randomAnnounceTexts).toEqual({
      custom: [
        { id: "custom-a", scope: "works", text: { es: "Obras en el vestíbulo." } },
        { id: "custom-b", scope: "station", text: { ca: "Avís propi." } },
      ],
      edits: { "yellow-line": { text: { es: "Detrás de la línea amarilla." } }, gap: { off: true } },
    });
    const pub = await request.get(`/api/stations/${stationUuid}/config`);
    expect(pub.body.randomAnnounceTexts.custom).toHaveLength(2);
  });

  it("un valor que no es booleano no activa la megafonía", async () => {
    const put = await request.put(`/admin/stations/${stationId}/config`).set("Authorization", ADMIN).set("X-Organization-Id", String(orgId)).set(R)
      .send({ autoAnnounce: "quizá", autoAnnounceEvents: "no-es-json" });
    expect(put.body.autoAnnounce).toBe(false);
    // Una lista de eventos inválida vuelve a la lista por defecto.
    expect(put.body.autoAnnounceEvents).toEqual(["pre_departure", "ready_to_depart", "imminent_departure", "arriving", "delay", "cancelled", "platform_change"]);
  });
});
