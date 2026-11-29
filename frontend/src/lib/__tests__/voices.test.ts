import { describe, it, expect } from "vitest";
import { groupVoices, pickVoiceForLanguage, voicesForLanguage } from "../voices";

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
