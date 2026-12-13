import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";

const H = { Authorization: `Basic ${Buffer.from("admin:railboard").toString("base64")}`, "X-Organization-Id": "1", "X-Requested-With": "railboard" };
// Un MP3 mínimo (cabecera de frame MPEG-1 Layer III válida) basta para que se detecte por su contenido.
const MP3 = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(417)]);
const NOT_AUDIO = Buffer.from("esto no es audio, es texto plano");

let request, db, stationId, uuid, uploadsDir;

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-jingle-"));
  process.env.DB_PATH = path.join(dir, "t.db");
  const express = (await import("express")).default;
  const routes = (await import("../routes.js")).default;
  const { runMigrations } = await import("../migrations.js");
  db = await import("../db.js");
  const { ensureBootstrapAdmin } = await import("../services/users.js");
  runMigrations(db.db);
  ensureBootstrapAdmin();
  const app = express();
  app.use(express.json());
  app.use("/api", routes);
  request = (await import("supertest")).default(app);
  const created = db.stations.create({ name: "Estación de prueba", organization_id: 1 });
  stationId = Number(created.lastInsertRowid);
  uuid = db.stations.get(stationId).uuid;
  uploadsDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../uploads");
});
afterAll(() => { delete process.env.DB_PATH; });

const upload = (slot, buf = MP3, name = "jingle.mp3") =>
  request.post(`/api/stations/${stationId}/jingles/${slot}`).set(H).attach("file", buf, name);
const cfg = () => request.get(`/api/stations/${uuid}/config`);

describe("jingles de pre-anuncio por display", () => {
  it("sin jingles por defecto", async () => {
    expect((await cfg()).body.jingles).toEqual({});
  });

  it("sube un jingle, aparece en la configuración pública y se sustituye al subir otro", async () => {
    const first = await upload("train");
    expect(first.status).toBe(200);
    const url = first.body.jingles.train;
    expect(url).toMatch(/^\/uploads\/[\w.-]+\.mp3$/);
    expect((await cfg()).body.jingles.train).toBe(url);
    expect(fs.existsSync(path.join(uploadsDir, path.basename(url)))).toBe(true);

    const second = await upload("train");
    expect(second.body.jingles.train).not.toBe(url);
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.existsSync(path.join(uploadsDir, path.basename(url)))).toBe(false); // el anterior se borra
  });

  it("rechaza un archivo que no es audio aunque se llame .mp3, y un hueco que no existe", async () => {
    const bad = await upload("incident", NOT_AUDIO);
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect((await cfg()).body.jingles.incident).toBeUndefined();
    const slot = await upload("inventado");
    expect(slot.status).toBe(400);
    const none = await request.post(`/api/stations/${stationId}/jingles/general`).set(H);
    expect(none.status).toBe(400);
  });

  it("guardar la configuración con una copia antigua no pisa ni borra los jingles", async () => {
    await upload("general");
    const before = (await cfg()).body;
    const put = await request.put(`/api/stations/${stationId}/config`).set(H)
      .send({ ...before, jingles: { train: "/uploads/inventado.mp3" }, station_name: "Otro nombre" });
    expect(put.status).toBe(200);
    expect(put.body.jingles).toEqual(before.jingles);
    expect(put.body.station_name).toBe("Otro nombre");
  });

  it("solo admite archivos propios: una URL externa en la configuración se descarta", async () => {
    db.setStationDisplayConfig(stationId, { jingles: { general: "https://evil.test/x.mp3", train: "/uploads/../../etc/passwd" } });
    expect((await cfg()).body.jingles).toEqual({});
  });

  it("borra un jingle y su archivo", async () => {
    const up = await upload("incident");
    const url = up.body.jingles.incident;
    const del = await request.delete(`/api/stations/${stationId}/jingles/incident`).set(H);
    expect(del.status).toBe(200);
    expect(del.body.jingles.incident).toBeUndefined();
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.existsSync(path.join(uploadsDir, path.basename(url)))).toBe(false);
  });

  it("no se puede tocar el jingle de un display de otra organización", async () => {
    const other = db.stations.create({ name: "Ajena", organization_id: 999 });
    const res = await request.post(`/api/stations/${Number(other.lastInsertRowid)}/jingles/train`).set(H).attach("file", MP3, "j.mp3");
    expect(res.status).toBe(404);
  });
});
