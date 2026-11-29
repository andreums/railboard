import { describe, it, expect } from "vitest";
import { defaultTemplate, renderTemplate, serviceLabel, getAnnouncementTemplate, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_TYPE_LABELS } from "../tts";

const train = { number: "AVE 123", type_name: "AVE", type_code: "AVE", operator_name: "Renfe", destination: "Barcelona Sants", platform: "1", sector: "A" };

describe("announcement templates", () => {
  it("starts with the service and says type and operator once", () => {
    expect(renderTemplate(defaultTemplate("departures", "es"), train, "es")).toBe(
      "AVE de Renfe 123 con destino a Barcelona Sants, efectuará su salida por la vía 1, sector A.",
    );
  });
  it("fills {delay} from scheduled and expected times", () => {
    const late = { ...train, scheduled_time: "13:57", expected_time: "14:09" };
    expect(renderTemplate(defaultTemplate("delay", "es"), late, "es")).toContain("retraso aproximado de 12 minutos");
  });
  it("localises the operator wording", () => {
    expect(serviceLabel(train, "en")).toBe("Renfe AVE");
    expect(serviceLabel({ type_name: "OUIGO", operator_name: "Ouigo" })).toBe("OUIGO");
    expect(serviceLabel({ type_name: "AVE" })).toBe("AVE");
  });
  it("upgrades a saved copy of the old default template", () => {
    const old = "Atención. Tren {type_name} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.";
    const cfg = { announce_templates_map: JSON.stringify({ es: { departures: old, arrivals: "custom {number}" } }) };
    expect(getAnnouncementTemplate(cfg as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    const prevDefault = old.replace("{type_name}", "{service}");
    const cfg2 = { announce_templates_map: JSON.stringify({ es: { departures: prevDefault } }) };
    expect(getAnnouncementTemplate(cfg2 as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    expect(getAnnouncementTemplate(cfg as never, "arrivals", "es")).toBe("custom {number}");
  });
  it("has a template for every announcement type in every language, without 'Atención'", () => {
    for (const lang of ["es", "ca", "en", "fr", "eu", "gl"]) {
      const seen = new Set<string>();
      for (const type of ANNOUNCEMENT_TYPES) {
        const t = defaultTemplate(type, lang);
        expect(t, `${lang}/${type}`).toContain("{service}");
        expect(t).not.toMatch(/^(Atención|Atenció|Attention|Adi)\b/);
        seen.add(t);
        expect(ANNOUNCEMENT_TYPE_LABELS[type]).toBeTruthy();
      }
      expect(seen.size).toBe(ANNOUNCEMENT_TYPES.length); // ningún tipo cae en otro por defecto
    }
  });
  it("fills {time} with the scheduled time", () => {
    expect(renderTemplate("{time}", { ...train, scheduled_time: "13:57:00" })).toBe("13:57");
  });
});
