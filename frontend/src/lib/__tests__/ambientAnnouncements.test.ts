import { describe, it, expect } from "vitest";
import { AMBIENT_MESSAGES, ambientMessages, ambientText, nextAmbientDelayMs, normalizeMinutes, pickAmbient } from "../ambientAnnouncements";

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

describe("avisos de obras e incidencias", () => {
  it("solo salen si se activa su ámbito y tienen todos los idiomas", () => {
    expect(pickAmbient(["works"], null, () => 0)?.scope).toBe("works");
    expect(pickAmbient(["platform", "station"], null, () => 0.999)?.scope).not.toBe("works");
    for (const m of AMBIENT_MESSAGES.filter((x) => x.scope === "works")) {
      for (const l of ["es", "ca", "en", "fr", "eu", "gl"] as const) expect(m.text[l]).toBeTruthy();
    }
  });
});

describe("textos editados y avisos propios", () => {
  it("aplica ediciones, quita los desactivados y añade los propios", () => {
    const msgs = ambientMessages({
      edits: { "yellow-line": { text: { es: "Manténganse tras la línea amarilla, por favor." } }, gap: { off: true } },
      custom: [{ id: "custom-1", scope: "station", text: { es: "Aviso propio de prueba." } }, { id: "custom-2", scope: "station", text: {} }],
    });
    expect(msgs.find((m) => m.id === "yellow-line")?.text.es).toBe("Manténganse tras la línea amarilla, por favor.");
    expect(msgs.find((m) => m.id === "yellow-line")?.text.ca).toContain("línia groga"); // los demás idiomas siguen igual
    expect(msgs.some((m) => m.id === "gap")).toBe(false);
    expect(msgs.find((m) => m.id === "custom-1")?.custom).toBe(true);
    expect(msgs.some((m) => m.id === "custom-2")).toBe(false); // sin texto no suena
  });
  it("un aviso propio sin traducir no se dice en ese idioma", () => {
    const [m] = ambientMessages({ custom: [{ id: "c", scope: "works", text: { es: "Obras." } }] }).filter((x) => x.id === "c");
    expect(ambientText(m, "es")).toBe("Obras.");
    expect(ambientText(m, "ca")).toBe("");
    expect(pickAmbient(["works"], null, () => 0.999, ambientMessages({ custom: [{ id: "c", scope: "works", text: { es: "Obras." } }], edits: Object.fromEntries(AMBIENT_MESSAGES.filter((x) => x.scope === "works").map((x) => [x.id, { off: true }])) }))?.id).toBe("c");
  });
});
