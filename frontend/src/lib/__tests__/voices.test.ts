import { describe, it, expect } from "vitest";
import { BROWSER_VOICE, voiceModeOf, voicesForMode, groupVoices, pickVoiceForLanguage, voicesForLanguage } from "../voices";
import { getVoiceURIForLanguage } from "../tts";

const v = (name: string, lang: string, localService: boolean, isDefault = false) =>
  ({ name, lang, voiceURI: name, localService, default: isDefault }) as SpeechSynthesisVoice;
const voices = [
  v("Google español", "es-ES", false),
  v("Mónica", "es-ES", true),
  v("Paulina", "es_MX", true),
  v("Montse", "ca-ES", true),
  v("Samantha", "en-US", true, true),
];

describe("voices", () => {
  it("filters by language prefix", () => {
    expect(voicesForLanguage(voices, "es").map((x) => x.name)).toEqual(["Google español", "Mónica", "Paulina"]);
    expect(voicesForLanguage(voices, "eu")).toEqual([]);
  });
  it("groups local first, sorted by name", () => {
    const g = groupVoices(voicesForLanguage(voices, "es"));
    expect(g.local.map((x) => x.name)).toEqual(["Mónica", "Paulina"]);
    expect(g.online.map((x) => x.name)).toEqual(["Google español"]);
  });
  it("prefers a local voice when picking automatically", () => {
    expect(pickVoiceForLanguage(voices, "es")?.name).toBe("Mónica");
    expect(pickVoiceForLanguage(voices, "en")?.name).toBe("Samantha");
    expect(pickVoiceForLanguage(voices, "gl")).toBeNull();
  });
  it("puts server (Piper) voices in their own group", () => {
    const piper = { name: "Antton (Piper)", lang: "eu-ES", voiceURI: "piper:eu_ES-antton-medium", localService: true, default: false } as SpeechSynthesisVoice;
    const g = groupVoices([...voices, piper]);
    expect(g.server.map((x) => x.name)).toEqual(["Antton (Piper)"]);
    expect(g.local.some((x) => x.voiceURI.startsWith("piper:"))).toBe(false);
    expect(pickVoiceForLanguage([...voices, piper], "eu")?.voiceURI).toBe("piper:eu_ES-antton-medium");
  });
});

describe("valencian voices", () => {
  it("uses Catalan voices for Valencian", () => {
    const montse = { name: "Montse", lang: "ca-ES", voiceURI: "Montse", localService: true, default: false } as SpeechSynthesisVoice;
    expect(voicesForLanguage([montse], "va")).toEqual([montse]);
  });
});

describe("modos de megafonía", () => {
  const voice = (voiceURI: string, extra: object = {}) => ({ name: voiceURI, lang: "es-ES", voiceURI, localService: true, default: false, ...extra });
  const list = [voice("Monica"), voice("piper:es_ES-davefx-medium"), voice("piper:banco-colmenar.es", { kind: "bank" })];

  it("deduce el modo de la voz guardada", () => {
    expect(voiceModeOf("", list)).toBe("auto");
    expect(voiceModeOf(BROWSER_VOICE, list)).toBe("browser");
    expect(voiceModeOf("Monica", list)).toBe("browser");
    expect(voiceModeOf("piper:es_ES-davefx-medium", list)).toBe("piper");
    expect(voiceModeOf("piper:banco-colmenar.es", list)).toBe("bank");
    expect(voiceModeOf("piper:banco-colmenar.es", [])).toBe("bank");
  });

  it("ofrece en cada modo solo sus voces", () => {
    expect(voicesForMode(list, "browser", "es").map((v) => v.voiceURI)).toEqual(["Monica"]);
    expect(voicesForMode(list, "piper", "es").map((v) => v.voiceURI)).toEqual(["piper:es_ES-davefx-medium"]);
    expect(voicesForMode(list, "bank", "es").map((v) => v.voiceURI)).toEqual(["piper:banco-colmenar.es"]);
    expect(voicesForMode(list, "bank", "ca")).toEqual([]);
  });

  it("la voz del navegador gana a una voz general del servidor", () => {
    const config = { tts_voice: "piper:banco-colmenar.es", tts_voice_map: JSON.stringify({ es: BROWSER_VOICE }) };
    expect(getVoiceURIForLanguage(config, "es")).toBe(BROWSER_VOICE);
  });
});
