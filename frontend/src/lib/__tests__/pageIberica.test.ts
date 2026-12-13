import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { boardSnapshot, callsAfter, instantOf, platformsOf } from "../destinoteca/railboard";
import { select } from "../destinoteca/model/selection";
import { defaults } from "../destinoteca/params";
import { PAGE_MODELS, type PageModel } from "../../pages/DisplayPageIberica";

const NOW = Date.UTC(2026, 11, 12, 14, 0); // 15:00 en Madrid
const train = (over: Partial<Train>): Train => ({
  id: 1, number: "21510", operator_id: null, train_type_id: null, type_code: "C-4", origin: "Parla", destination: "Colmenar Viejo",
  stops: ["Atocha", "Recoletos", "Nuevos Ministerios", "Chamartín", "Colmenar Viejo"], scheduled_time: "15:08", expected_time: "15:08",
  platform: "2", sector: "", status: "Scheduled", ...over,
});

describe("trenes de railboard en el modelo de destinoteca", () => {
  it("la hora es de hoy, y la muy pasada, de mañana", () => {
    expect(instantOf("15:08", NOW)).toBe(NOW + 8 * 60000);
    expect(instantOf("05:00", NOW)! - NOW).toBe(14 * 3600000);
  });
  it("las paradas tras esta estación, sin ella ni el destino", () => {
    expect(callsAfter(train({}), "Atocha").map((c) => c.place.name)).toEqual(["Recoletos", "Nuevos Ministerios", "Chamartín"]);
  });
  it("vías de un andén", () => {
    expect(platformsOf("1, 2")).toEqual(["1", "2"]);
    expect(platformsOf("")).toEqual([]);
  });
});

describe("paneles PAGE Ibérica", () => {
  const rows = [
    train({}),
    train({ id: 2, number: "21420", destination: "Parla", platform: "1", scheduled_time: "15:12", expected_time: "15:12", stops: ["Getafe Centro", "Parla"] }),
    train({ id: 3, number: "21512", platform: "2", scheduled_time: "15:23", expected_time: "15:23" }),
  ];
  const snapshot = boardSnapshot(rows, { station: "Atocha", now: NOW, notices: [] });

  it("andén: el próximo tren de su vía, los minutos y las paradas en el LED", async () => {
    const def = PAGE_MODELS.page_anden;
    const options = defaults(def.options);
    const view = select(snapshot, def.selection(options), { platforms: ["2"], cycle: false }, NOW);
    const impl = await def.load();
    const frame = impl.present(view, options) as Record<string, string>;
    expect(frame.text).toBe("COLMENAR VIEJO");
    expect(frame.minutes).toBe("8");
    expect(frame.platform).toBe("2");
    expect(frame.led).toContain("RECOLETOS");
  });

  it("vestíbulo de 4 líneas: los próximos trenes de toda la estación", async () => {
    const def = PAGE_MODELS.page_vestibulo_4;
    const options = defaults(def.options);
    const view = select(snapshot, def.selection(options), { platforms: [], cycle: false }, NOW);
    const frame = (await def.load()).present(view, options) as Record<string, string>;
    expect([frame.dest1, frame.dest2, frame.dest3]).toEqual(["COLMENAR VIEJO", "PARLA", "COLMENAR VIEJO"]);
    expect([frame.min1, frame.min2]).toEqual(["8", "12"]);
  });

  it("vestíbulo: los avisos del display en la fila LED", async () => {
    const def = PAGE_MODELS.page_vestibulo_2;
    const options = defaults(def.options);
    const withNotice = boardSnapshot(rows, { station: "Atocha", now: NOW, notices: ["Prohibido cruzar las vías"] });
    const view = select(withNotice, def.selection(options), { platforms: [], cycle: false }, NOW);
    expect(((await def.load()).present(view, options) as Record<string, string>).led).toBe("PROHIBIDO CRUZAR LAS VIAS");
  });

  it.each(Object.keys(PAGE_MODELS) as PageModel[])("%s se dibuja sin el logotipo de Cercanías", async (model) => {
    const def = PAGE_MODELS[model];
    const options = defaults(def.options);
    const view = select(snapshot, def.selection(options), { platforms: [], cycle: false }, NOW);
    const impl = await def.load();
    const svg = impl.renderToString(impl.present(view, options) as Record<string, unknown>, options);
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("#ef2c30");
  });
});
