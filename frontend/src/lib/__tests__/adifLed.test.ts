import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { adifFrame, adifRow, delayOf, placeText, trainText } from "../adifled/railboard";
import { renderToString } from "../adifled/render";
import { DEFAULT_ADIF_OPTIONS } from "../adifled/def";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "3073", operator_id: null, train_type_id: null, type_code: "AVE", origin: "Barcelona-Sants", destination: "Madrid-Puerta de Atocha",
  stops: [], scheduled_time: "15:02", expected_time: "15:02", platform: "7", sector: "", status: "Scheduled", ...over,
});

describe("tablero LED de ADIF", () => {
  it("rellena el número a cinco cifras y pone el producto delante", () => {
    expect(trainText({ type_code: "AVE", number: "3073" })).toBe("AVE 03073");
    expect(trainText({ type_code: "AVANT", number: "03073/34073" })).toBe("A 03073/34073");
  });
  it("escribe tildes y eñes en minúscula, como el tablero, y corta en palabra completa", () => {
    expect(placeText("A Coruña")).toBe("A CORUñA");
    expect(placeText("Santiago de Compostela-Daniel Castelao")).toBe("SANTIAGO DE");
  });
  it("dice ESTIMADO con 3 minutos o más de retraso, DEMORADO o CANCELADO", () => {
    expect(adifRow(train({ expected_time: "15:12" }), "departures").remarks).toBe("ESTIMADO 15:12");
    expect(adifRow(train({ expected_time: "15:04", status: "Delayed" }), "departures").remarks).toBe("DEMORADO");
    expect(adifRow(train({ status: "Cancelled" }), "departures").remarks).toBe("CANCELADO");
    expect(adifRow(train({}), "departures").remarks).toBe("");
    expect(delayOf("23:58", "00:05")).toBe(7);
  });
  it("en llegadas muestra la procedencia; sin vía, un guion", () => {
    const row = adifRow(train({ platform: "" }), "arrivals");
    expect(row.place).toBe("BARCELONA-SANTS");
    expect(row.platform).toBe("-");
  });
  it("siete filas y, sin avisos, el título en la fila ancha", () => {
    const frame = adifFrame([train({})], { mode: "departures" });
    expect(frame.rows).toHaveLength(7);
    expect(frame.wide).toBe("SALIDAS/DEPARTURES");
    expect(adifFrame([], { mode: "departures", notices: ["Obras en la vía 3"] }).wide).toBe("OBRAS EN LA VIA 3");
  });
  it("se dibuja sin el logotipo de ADIF", () => {
    const svg = renderToString(adifFrame([train({})], { mode: "departures" }), DEFAULT_ADIF_OPTIONS);
    expect(svg).toContain("Salidas");
    expect(svg).toContain("DEPARTURES");
    expect(svg).not.toMatch(/adif-logo|mp-logo/i);
  });
  it("ordena por hora: los que van tarde, en su puesto; una hora muy pasada, al final", () => {
    const rows = ["15:44", "16:30", "00:33", "14:52", "14:55"].map((t, i) => train({ id: i, scheduled_time: t, expected_time: t }));
    const frame = adifFrame(rows, { mode: "departures", now: new Date(2026, 11, 12, 15, 48) });
    expect(frame.rows.slice(0, 5).map((r) => r.time)).toEqual(["14:52", "14:55", "15:44", "16:30", "00:33"]);
  });
});

describe("teleindicador ADIF: mayúsculas sin acentos y observaciones", () => {
  it("sin acentos", () => {
    expect(adifRow(train({ destination: "León" }), "departures").place.trim()).toBe("LEON");
    expect(adifFrame([], { mode: "departures", notices: ["Vía 3: precaución"] }).wide).toBe("VIA 3: PRECAUCION");
  });
  it("las observaciones del tren cuando no hay retraso", () => {
    expect(adifRow(train({ observations: "Efectúa parada en Ávila" }), "departures").remarks).toBe("EFECTUA PARADA EN AVILA");
  });
});

describe("los LED de PAGE desplazan siempre", () => {
  it("con desplazamiento, el texto entra por la derecha aunque quepa", async () => {
    const { ledWindow } = await import("../destinoteca/replicas/page-iberica-electromagneticos/parts");
    expect(ledWindow([1, 2], 4, 0)).toEqual([0, 0, 0, 0]);
    expect(ledWindow([1, 2], 4, 2)).toEqual([0, 0, 1, 2]);
    expect(ledWindow([1, 2], 4, -1)).toEqual([0, 1, 2, 0]);
  });
});
