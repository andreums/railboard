import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "http";
import path from "path";
import fs from "fs";
import os from "os";

const basic = (u, p) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;
const ADMIN = basic("admin", "adminpass1");
const HASH = "a".repeat(32);
let request;
let fake;
let ORG;
const seen = [];

beforeAll(async () => {
  // railboard-voice simulado
  fake = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      const multipart = String(req.headers["content-type"]).startsWith("multipart/");
      const body = raw ? (multipart ? raw : JSON.parse(raw)) : null;
      seen.push({ method: req.method, url: req.url, body, range: req.headers.range });
      const send = (status, data) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      if (req.url === "/voices" && req.method === "GET") {
        return send(200, {
          voices: [{ id: "es_ES-davefx-medium", name: "Davefx", lang: "es-ES", quality: "medium", engine: "piper" }],
          profiles: [{ id: "clasica", name: "Megafonía clásica", revision: 3, voices: { es: "es_ES-davefx-medium", ca: "no-instalada" } },
            { id: "voz-priv", name: "Privada", clone: "x", public: false, organization: Number(ORG), consent: { speaker: "Ana" }, voices: { es: "es_ES-davefx-medium" } },
            { id: "voz-otra", name: "De otra", clone: "y", public: false, organization: 999, voices: { es: "es_ES-davefx-medium" } },
            { id: "banco-x", name: "Banco", clone: "bank:x:abc", public: true, organization: 999, voices: { es: "es_ES-davefx-medium" } }],
        });
      }
      if (req.url === "/voices/clone") return send(201, { id: "voz-nueva" });
      if (req.url === "/synthesize") return send(200, { id: HASH, raw_id: HASH, text: body.text });
      if (req.url === "/announcements/generate") return send(200, { id: HASH, parts: [{ text: "Uno." }, { text: "Dos." }] });
      if (req.url === `/audio/${HASH}`) {
        res.writeHead(200, { "Content-Type": "audio/wav" });
        return res.end("RIFF-falso");
      }
      send(422, { detail: [{ msg: "dato no válido" }] });
    });
  });
  await new Promise((resolve) => fake.listen(0, "127.0.0.1", resolve));
  process.env.RAILBOARD_VOICE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "railboard-voice-")), "test.db");
  process.env.ADMIN_PASSWORD = "adminpass1";
  const express = (await import("express")).default;
  const { runMigrations } = await import("../migrations.js");
  const { db } = await import("../db.js");
  const users = await import("../services/users.js");
  const orgs = await import("../services/organizations.js");
  runMigrations(db);
  users.ensureBootstrapAdmin();
  orgs.ensureOrganizationData();
  users.createUser({ username: "mira", password: "mira12345" });
  orgs.setMembership(orgs.getDefaultOrganization().id, users.findUserRowByName("mira").id, "viewer");
  users.clearCredentialCache();
  ORG = String(orgs.getDefaultOrganization().id);
  const app = express();
  app.use(express.json());
  app.use("/admin", (await import("../routes.js")).default);
  request = (await import("supertest")).default(app);
});

afterAll(() => {
  delete process.env.RAILBOARD_VOICE_URL;
  fake.close();
});

describe("voz a través de railboard-voice", () => {
  it("lista las voces y los perfiles que tienen voz instalada", async () => {
    const res = await request.get("/admin/tts/voices");
    expect(res.body.map((v) => v.id)).toEqual(["es_ES-davefx-medium", "clasica.es", "banco-x.es"]);
    expect(res.body[2].kind).toBe("bank");
    expect(res.body[1].kind).toBeUndefined();
    expect(res.body[1]).toMatchObject({ lang: "es-ES", rev: expect.stringMatching(/^[0-9a-f]{12}$/) });
  });

  it("sirve el audio de la megafonía sin señal previa", async () => {
    const res = await request.get("/admin/tts/speak").query({ voice: "clasica.es", text: "Hola" });
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-cache");
    expect(seen.find((s) => s.url === "/synthesize").body).toEqual({ text: "Hola", voice: "clasica.es", chime: false });
  });

  it("solo pasa al servicio un rango sencillo", async () => {
    const asked = async (range) => {
      seen.length = 0;
      await request.get(`/admin/voice/audio/${HASH}`).set("Range", range);
      return seen.find((s) => s.url === `/audio/${HASH}`).range;
    };
    expect(await asked("bytes=0-99")).toBe("bytes=0-99");
    expect(await asked("bytes=-500")).toBe("bytes=-500");
    expect(await asked("bytes=0-1,2-3,4-5")).toBeUndefined();
    expect(await asked("bytes=-")).toBeUndefined();
  });

  it("protege la gestión de perfiles y la caché", async () => {
    expect((await request.post("/admin/voice/profiles").send({ id: "x", name: "X" })).status).toBe(401);
    expect((await request.delete("/admin/voice/cache").set("Authorization", basic("mira", "mira12345")).set("X-Organization-Id", ORG)).status).toBe(403);
    expect((await request.post("/admin/voice/preview").set("Authorization", basic("mira", "mira12345")).set("X-Organization-Id", ORG).send({ text: "a" })).status).toBe(403);
  });

  it("guarda el historial de anuncios de la organización", async () => {
    const made = await request.post("/admin/voice/announcements").set("Authorization", ADMIN).set("X-Organization-Id", ORG).send({ voice: "clasica", languages: ["es"], texts: { es: "Uno." } });
    expect(made.status).toBe(200);
    const history = await request.get("/admin/voice/history").set("Authorization", ADMIN).set("X-Organization-Id", ORG);
    expect(history.body[0].parts[0]).toEqual({ language: "es", text: "Uno." });
    expect(history.body[0]).toMatchObject({ voice: "clasica", text: "Uno. Dos.", audio_id: HASH, created_by: "admin" });
  });

  it("traslada los errores del servicio y no acepta ids de audio raros", async () => {
    const res = await request.put("/admin/voice/profiles/x").set("Authorization", ADMIN).set("X-Organization-Id", ORG).send({ name: "X" });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("dato no válido");
    expect((await request.get("/admin/voice/audio/..%2Fprofiles")).status).toBe(404);
  });

  it("responde aunque el servicio esté caído", async () => {
    const url = process.env.RAILBOARD_VOICE_URL;
    process.env.RAILBOARD_VOICE_URL = "http://127.0.0.1:9";
    try {
      expect((await request.get("/admin/tts/voices")).body).toEqual([]);
      expect((await request.get("/admin/tts/speak").query({ voice: "x", text: "a" })).status).toBe(503);
    } finally {
      process.env.RAILBOARD_VOICE_URL = url;
    }
  });
});

describe("voces clonadas", () => {
  const get = (url, user = ADMIN) => request.get(url).set("Authorization", user).set("X-Organization-Id", ORG);

  it("una voz privada no sale en la lista pública ni se puede usar sin sesión", async () => {
    const list = await request.get("/admin/tts/voices");
    expect(list.body.map((v) => v.id).join()).not.toContain("voz-");
    const speak = await request.get("/admin/tts/speak?voice=voz-priv.es&text=Hola");
    expect(speak.status).toBe(404);
  });

  it("la de otra organización no existe para esta", async () => {
    const catalog = await get("/admin/voice/catalog");
    expect(catalog.body.profiles.map((p) => p.id)).toEqual(["clasica", "voz-priv"]);
    const preview = await get("/admin/voice/catalog").then(() =>
      request.post("/admin/voice/preview").set("Authorization", ADMIN).set("X-Organization-Id", ORG).send({ voice: "voz-otra.es", text: "Hola" }));
    expect(preview.status).toBe(404);
  });

  it("solo quien administra la plataforma puede clonar, y la organización la pone el servidor", async () => {
    const denied = await request.post("/admin/voice/clone").set("Authorization", basic("mira", "mira12345")).set("X-Organization-Id", ORG)
      .attach("sample", Buffer.from("x"), "a.wav");
    expect(denied.status).toBe(403);
    const ok = await request.post("/admin/voice/clone").set("Authorization", ADMIN).set("X-Organization-Id", ORG)
      .field("name", "Ana").field("speaker", "Ana").field("consent", "true").field("organization", "999").attach("sample", Buffer.from("audio"), "a.wav");
    expect([ok.status, ok.body.error]).toEqual([201, undefined]);
    expect(ok.status).toBe(201);
    const sent = seen.filter((r) => r.url === "/voices/clone").pop().body;
    expect(sent).toContain(`name="organization"\r\n\r\n${ORG}\r\n`);
    expect(sent).not.toContain("999");
  });

  it("no borra una voz clonada que usa una estación", async () => {
    const { db } = await import("../db.js");
    db.prepare("INSERT INTO config (key, value) VALUES ('tts_voice', 'piper:voz-priv.es') ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
    const res = await request.delete("/admin/voice/profiles/voz-priv").set("Authorization", ADMIN).set("X-Organization-Id", ORG);
    db.prepare("DELETE FROM config WHERE key = 'tts_voice'").run();
    expect(res.status).toBe(409);
  });
});
