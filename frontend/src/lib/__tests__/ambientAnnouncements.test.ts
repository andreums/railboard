import { describe, it, expect } from "vitest";
import { AMBIENT_MESSAGES, ambientText, nextAmbientDelayMs, normalizeMinutes, pickAmbient } from "../ambientAnnouncements";

const LANGS = ["es", "ca", "en", "fr", "eu", "gl"] as const;

describe("avisos aleatorios", () => {
  it("todos los avisos tienen texto en todos los idiomas", () => {
    for (const m of AMBIENT_MESSAGES) for (const l of LANGS) expect(m.text[l].length, `${m.id}/${l}`).toBeGreaterThan(10);
  });

  it("incluye prohibido fumar y billete obligatorio", () => {
    expect(ambientText(AMBIENT_MESSAGES.find((m) => m.id === "smoking")!, "es")).toMatch(/prohibido fumar/);
    expect(ambientText(AMBIENT_MESSAGES.find((m) => m.id === "ticket-required")!, "es")).toMatch(/obligatorio.*billete/);
  });

  it("respeta el ámbito y nunca repite el último", () => {
    for (let i = 0; i < 50; i++) {
      const m = pickAmbient(["platform"], "gap")!;
      expect(m.scope).toBe("platform");
      expect(m.id).not.toBe("gap");
    }
    expect(pickAmbient([])).toBeNull();
  });

  it("el idioma desconocido cae a español y valenciano a catalán", () => {
    const m = AMBIENT_MESSAGES[0];
    expect(ambientText(m, "xx")).toBe(m.text.es);
    expect(ambientText(m, "va")).toBe(m.text.ca);
  });

  it("el intervalo se acota y varía ±30 %", () => {
    expect(normalizeMinutes(0)).toBe(1);
    expect(normalizeMinutes(999)).toBe(120);
    expect(normalizeMinutes("abc")).toBe(10);
    expect(nextAmbientDelayMs(10, () => 0)).toBe(420_000);
    expect(nextAmbientDelayMs(10, () => 1)).toBe(780_000);
  });
});
