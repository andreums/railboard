import { describe, it, expect, beforeAll } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";

let request;
let users;

const basic = (u, p) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;

beforeAll(async () => {
  process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-users-")), "test.db");
  process.env.ADMIN_PASSWORD = "adminpass1";
  const express = (await import("express")).default;
  const { runMigrations } = await import("../migrations.js");
  const { db } = await import("../db.js");
  users = await import("../services/users.js");
  runMigrations(db);
  users.ensureBootstrapAdmin();
  const routes = (await import("../routes.js")).default;
  const app = express();
  app.use(express.json());
  app.use("/admin", routes);
  request = (await import("supertest")).default(app);
});

describe("hash de contraseñas", () => {
  it("verifica la contraseña correcta y rechaza otras", () => {
    const h = users.hashPassword("secreto-largo");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(users.verifyPassword("secreto-largo", h)).toBe(true);
    expect(users.verifyPassword("otra-cosa", h)).toBe(false);
    expect(users.verifyPassword("x", "texto-plano")).toBe(false);
  });

  it("valida usuario, contraseña y rol", () => {
    expect(users.validateUserInput({ username: "ab", password: "12345678" })).toMatch(/usuario/);
    expect(users.validateUserInput({ username: "ana", password: "corta" })).toMatch(/contraseña/);
    expect(users.validateUserInput({ username: "ana", password: "12345678" })).toBeNull();
  });
});

describe("control de acceso del panel", () => {
  it("rechaza credenciales incorrectas y ausentes", async () => {
    expect((await request.get("/admin/auth/check")).status).toBe(401);
    expect((await request.get("/admin/auth/check").set("Authorization", basic("admin", "mal"))).status).toBe(401);
  });

  it("el admin inicial (ADMIN_PASSWORD) puede entrar y escribir", async () => {
    const res = await request.get("/admin/auth/check").set("Authorization", basic("admin", "adminpass1"));
    expect(res.status).toBe(200);
    expect(res.body.user.is_platform_admin).toBe(true);
    expect(res.body.memberships[0].role).toBe("owner");
  });

  it("un viewer lee pero no escribe ni gestiona usuarios", async () => {
    const admin = basic("admin", "adminpass1");
    const created = await request.post("/admin/users").set("Authorization", admin)
      .send({ username: "lector", password: "lectura123" });
    expect(created.status).toBe(201);
    expect(created.body.password_hash).toBeUndefined();

    const viewer = basic("lector", "lectura123");
    expect((await request.get("/admin/auth/check").set("Authorization", viewer)).status).toBe(200);
    expect((await request.get("/admin/users").set("Authorization", viewer)).status).toBe(403);
    expect((await request.post("/admin/operators").set("Authorization", viewer).send({ name: "X" })).status).toBe(403);
    // Sin membresía no hay acceso a los datos de la organización por defecto
    expect((await request.get("/admin/displays").set("Authorization", viewer).set("X-Organization-Id", "1")).status).toBe(403);
  });

  it("no deja desactivar ni quitar el rol al último admin", async () => {
    const admin = basic("admin", "adminpass1");
    const self = await request.get("/admin/auth/check").set("Authorization", admin);
    const res = await request.patch(`/admin/users/${self.body.user.id}`).set("Authorization", admin).send({ active: false });
    expect(res.status).toBe(409);
  });

  it("un usuario desactivado deja de poder entrar", async () => {
    const admin = basic("admin", "adminpass1");
    const list = await request.get("/admin/users").set("Authorization", admin);
    const lector = list.body.find((u) => u.username === "lector");
    const off = await request.patch(`/admin/users/${lector.id}`).set("Authorization", admin).send({ active: false });
    expect(off.status).toBe(200);
    expect((await request.get("/admin/auth/check").set("Authorization", basic("lector", "lectura123"))).status).toBe(401);
  });

  it("el nombre de usuario no distingue mayúsculas", async () => {
    const res = await request.get("/admin/auth/check").set("Authorization", basic("ADMIN", "adminpass1"));
    expect(res.status).toBe(200);
  });
});
