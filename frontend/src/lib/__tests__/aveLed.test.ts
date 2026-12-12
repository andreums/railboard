import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { aveFrame, aveRow, trainCells, trainFor } from "../avemb/railboard";
import { renderToString } from "../avemb/render";
import { DEFAULT_AVE_OPTIONS } from "../avemb/def";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "3123", operator_id: null, train_type_id: null, type_code: "AVE", origin: "Madrid", destination: "Barcelona-Sants",
  stops: [], scheduled_time: "14:31", expected_time: "14:31", platform: "6", sector: "", status: "Scheduled", ...over,
});

describe("tablero LED AVE Madrid-Barcelona", () => {
  it("cabe en 8 celdas: pierde los ceros del número antes que el producto", () => {
    expect(trainFor({ type_code: "AVE", number: "3123" })).toBe("AVE 3123");
    expect(trainFor({ type_code: "R", number: "15624" })).toBe("R 15624");
    expect(trainFor({ type_code: "AVANT", number: "8131" })).toBe("AVA 8131");
  });
  it("con la cara de ADIF, el número a la derecha", () => {
    expect(trainCells("R 15624")).toBe("R  15624");
    expect(aveRow(train({}), { mode: "departures", face: "adif", regional: "ca" }).train).toBe("AVE 3123");
  });
  it("observaciones en catalán con los rótulos en catalán", () => {
    const row = aveRow(train({ expected_time: "14:40" }), { mode: "departures", face: "white", regional: "ca" });
    expect(row.remarks).toBe("ESTIMAT 14:40");
  });
  it("siete filas; sin avisos, el título en la fila de abajo", () => {
    const frame = aveFrame([train({})], { mode: "departures", face: "white", regional: "ca" });
    expect(frame.rows).toHaveLength(7);
    expect(frame.wide).toBe("SORTIDES/SALIDAS");
  });
  it("se dibuja con la cara blanca y su reloj, sin logotipos", () => {
    const frame = aveFrame([train({})], { mode: "departures", face: "white", regional: "ca" }, { now: Date.UTC(2026, 11, 12, 13, 31) });
    const svg = renderToString(frame, DEFAULT_AVE_OPTIONS);
    expect(svg).toContain("Sortides");
    expect(svg).toContain("#1f5aa6");
  });
  it("todo en mayúsculas y sin acentos", () => {
    const row = aveRow(train({ destination: "San Sebastián-Donostia", type_code: "Alvia" }), { mode: "departures", face: "white", regional: "ca" });
    expect(row.place).toBe("SAN SEBASTIAN");
    expect(aveRow(train({ destination: "A Coruña" }), { mode: "departures", face: "white", regional: "" }).place).toBe("A CORUNA");
    expect(aveFrame([], { mode: "departures", face: "white", regional: "ca" }, { notices: ["Vía 3: precaución"] }).wide).toBe("VIA 3: PRECAUCION");
  });
  it("sin retraso, las observaciones del tren", () => {
    const row = aveRow(train({ observations: "Tren con parada en Tarragona y Camp de Tarragona" }), { mode: "departures", face: "white", regional: "ca" });
    expect(row.remarks).toBe("TREN CON PARADA EN TARRAGONA Y CAMP DE TARRAGONA");
  });
});

describe("desplazamiento del tablero AVE", () => {
  it("el texto entra por la derecha y sale por la izquierda", async () => {
    const { scrollWindow } = await import("../avemb/render");
    const strip = [1, 2, 3];
    expect(scrollWindow(strip, 5, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(scrollWindow(strip, 5, 1)).toEqual([0, 0, 0, 0, 1]);
    expect(scrollWindow(strip, 5, 5)).toEqual([1, 2, 3, 0, 0]);
    expect(scrollWindow(strip, 5, 8)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("rótulos del tablero AVE con o sin catalán", () => {
  const opts = (mode: "departures" | "arrivals", regional: "" | "ca") => ({ ...DEFAULT_AVE_OPTIONS, mode, regional });
  it("salidas y llegadas, en catalán y castellano", () => {
    expect(renderToString(aveFrame([], opts("departures", "ca")), opts("departures", "ca"))).toContain("Sortides");
    const arr = renderToString(aveFrame([], opts("arrivals", "ca")), opts("arrivals", "ca"));
    expect(arr).toContain("Arribades");
    expect(arr).toContain("Llegadas");
    expect(aveFrame([], opts("arrivals", "ca")).wide).toBe("ARRIBADES/LLEGADAS");
  });
  it("sin catalán, solo castellano", () => {
    const svg = renderToString(aveFrame([], opts("departures", "")), opts("departures", ""));
    expect(svg).toContain("Salidas");
    expect(svg).not.toContain("Sortides");
    expect(aveFrame([], opts("arrivals", "")).wide).toBe("LLEGADAS");
  });
  it("el parámetro lengua manda sobre la configuración", async () => {
    const { aveRegionalOf } = await import("../../pages/DisplayAveLed");
    expect(aveRegionalOf("es", true)).toBe("");
    expect(aveRegionalOf("ca", false)).toBe("ca");
    expect(aveRegionalOf(null, false)).toBe("");
    expect(aveRegionalOf(null, undefined)).toBe("ca");
  });
});
