import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-tts-"));
process.env.RAILBOARD_TTS_DIR = dir;

let mod;
beforeAll(async () => {
  mod = await import("../services/offlineTts.js");
});

describe("offline TTS", () => {
  it("lists nothing when Piper is not installed", () => {
    expect(mod.listOfflineVoices()).toEqual([]);
  });

  it("lists installed voices with language from their config", () => {
    fs.mkdirSync(path.join(dir, "voices"), { recursive: true });
    fs.mkdirSync(path.join(dir, "venv", "bin"), { recursive: true });
    fs.writeFileSync(path.join(dir, "venv", "bin", "python"), "");
    fs.writeFileSync(path.join(dir, "voices", "eu_ES-antton-medium.onnx"), "x");
    fs.writeFileSync(path.join(dir, "voices", "eu_ES-antton-medium.onnx.json"), JSON.stringify({ language: { code: "eu_ES" } }));
    fs.writeFileSync(path.join(dir, "voices", "huerfana.onnx"), "x"); // sin .json: se ignora
    expect(mod.listOfflineVoices()).toEqual([{ id: "eu_ES-antton-medium", name: "Antton", lang: "eu-ES", quality: "medium" }]);
  });

  it("validates text and voice before synthesizing", async () => {
    await expect(mod.synthesize("eu_ES-antton-medium", "   ")).rejects.toMatchObject({ status: 400 });
    await expect(mod.synthesize("eu_ES-antton-medium", "x".repeat(mod.MAX_TTS_CHARS + 1))).rejects.toMatchObject({ status: 400 });
    await expect(mod.synthesize("no-existe", "Hola")).rejects.toMatchObject({ status: 404 });
  });
});
