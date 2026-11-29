import { describe, it, expect } from "vitest";
import { placeholdersToAsk, defaultTemplate, renderTemplate, serviceLabel, getAnnouncementTemplate, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_TYPE_LABELS } from "../tts";

const train = { number: "AVE 123", type_name: "AVE", type_code: "AVE", operator_name: "Renfe", destination: "Barcelona Sants", platform: "1", sector: "A" };

describe("announcement templates", () => {
  it("starts with the service and says type and operator once", () => {
    expect(renderTemplate(defaultTemplate("departures", "es"), train, "es")).toBe(
      "AVE Renfe 123 con destino a Barcelona Sants, efectuará su salida por vía 1, sector A.",
    );
  });
  it("fills {delay} from scheduled and expected times", () => {
    const late = { ...train, scheduled_time: "13:57", expected_time: "14:09" };
    expect(renderTemplate(defaultTemplate("delay", "es"), late, "es")).toContain("retraso aproximado de 12 minutos");
  });
  it("localises the operator wording", () => {
    expect(serviceLabel(train, "en")).toBe("AVE Renfe");
    expect(serviceLabel({ type_name: "Euromed", operator_name: "Renfe" }, "ca")).toBe("Euromed Renfe");
    expect(renderTemplate("vía {platform}", { ...train, platform: "07" })).toBe("vía 7");
    expect(renderTemplate("vía {platform}", { ...train, platform: "10" })).toBe("vía 10");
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
    for (const lang of ["es", "ca", "va", "en", "fr", "eu", "gl"]) {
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
  it("handles a commuter train without platform like the board does", () => {
    const c3 = { number: "76626", type_name: "Cercanías València C-3", operator_name: "Renfe", destination: "Buñol", origin: "València Estació del Nord", platform: "", sector: "D", scheduled_time: "13:00", expected_time: "13:04" };
    expect(renderTemplate(defaultTemplate("departures", "es"), c3, "es")).toBe("Cercanías València C-3 con destino a Buñol.");
    expect(renderTemplate(defaultTemplate("departures", "ca"), c3, "ca")).toBe("Rodalies València C-3 amb destinació Buñol.");
    expect(renderTemplate(defaultTemplate("delay", "eu"), c3, "eu")).toContain("Aldirikoak València C-3 trenak");
    expect(renderTemplate(defaultTemplate("platform_change", "es"), c3, "es")).toContain("por vía pendiente de asignar");
    expect(renderTemplate(defaultTemplate("departures", "es"), { ...c3, platform: "2" }, "es")).toBe(
      "Cercanías València C-3 con destino a Buñol, efectuará su salida por vía 2, sector D.",
    );
  });
  it("ignores a display copy of the old single-language template for other languages", () => {
    const cfg = {
      announce_templates_map: "{}",
      announce_departure: "Atención. Tren {type_name} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.",
    };
    expect(getAnnouncementTemplate(cfg as never, "departures", "ca")).toBe(defaultTemplate("departures", "ca"));
    expect(getAnnouncementTemplate(cfg as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    const custom = { announce_templates_map: "{}", announce_departure: "Mi aviso {number}" };
    expect(getAnnouncementTemplate(custom as never, "departures", "es")).toBe("Mi aviso {number}");
  });
  it("asks for missing data and for custom {?placeholders}", () => {
    const onTime = { ...train, scheduled_time: "13:57", expected_time: "13:57" };
    expect(placeholdersToAsk(defaultTemplate("delay", "es"), onTime, "es", "delay")).toEqual([{ key: "delay", label: "Minutos de retraso" }]);
    expect(placeholdersToAsk(defaultTemplate("delay", "es"), { ...onTime, expected_time: "14:10" }, "es", "delay")).toEqual([]);
    expect(placeholdersToAsk("Por {?motivo_de_la_incidencia}.", train)).toEqual([{ key: "?motivo_de_la_incidencia", label: "Motivo de la incidencia" }]);
    expect(placeholdersToAsk(defaultTemplate("platform_change", "es"), { ...train, platform: "" }, "es", "platform_change")).toEqual([{ key: "platform", label: "Nueva vía" }]);
    expect(renderTemplate(defaultTemplate("delay", "es"), onTime, "es", { delay: "15" })).toContain("retraso aproximado de 15 minutos");
    expect(renderTemplate("Por {?motivo}.", train, "es", { "?motivo": "obras" })).toBe("Por obras.");
  });
  it("speaks Valencian with its own forms and Catalan voices", () => {
    const c3 = { type_name: "Cercanías València C-3", operator_name: "Renfe", destination: "Buñol", platform: "2", sector: "" };
    expect(renderTemplate(defaultTemplate("departures", "va"), c3, "va")).toBe("Rodalia València C-3 amb destinació Buñol, efectuarà l'eixida per la via 2.");
    expect(renderTemplate(defaultTemplate("departures", "ca"), c3, "ca")).toBe("Rodalies València C-3 amb destinació Buñol, efectuarà la sortida per la via 2.");
  });
});
