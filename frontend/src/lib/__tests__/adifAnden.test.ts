import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { andenModelOf, cercaniasTime, stopsText, strip, timeText, trainText } from "../adifanden/board";
import { legendsFor } from "../adifanden/legends";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "15521", operator_id: null, train_type_id: null, type_code: "REG.EXP", origin: "Barcelona-Estació de França", destination: "Lleida-Pirineus",
  stops: ["Barcelona-Estació de França", "Lleida-Pirineus"], scheduled_time: "13:52", expected_time: "13:52", platform: "1", sector: "", status: "Scheduled", ...over,
} as Train);

describe("indicadores de andén de ADIF", () => {
  it("modelo: Cercanías por defecto, Lleida si se pide", () => {
    expect(andenModelOf("lleida")).toBe("lleida");
    expect(andenModelOf(undefined)).toBe("cercanias");
  });
  it("tren: «REG.EXP 15521» y solo la línea en Cercanías, «C7»", () => {
    expect(trainText(train({}))).toBe("REG.EXP 15521");
    expect(trainText(train({ type_code: "C-7", number: "36123" }))).toBe("C7");
  });
  it("hora: la de salida, o los minutos que faltan en el de Cercanías", () => {
    expect(timeText(train({ expected_time: "13:58" }))).toBe("13:58");
    expect(cercaniasTime(train({ scheduled_time: "10:31", expected_time: "10:31" }), new Date(2026, 11, 12, 10, 30))).toBe("1 min");
    expect(cercaniasTime(train({ scheduled_time: "12:00", expected_time: "12:00" }), new Date(2026, 11, 12, 10, 30))).toBe("12:00");
  });
  it("paradas que quedan, sin el destino; en Lleida separadas por comas", () => {
    const t = train({ origin: "Barcelona-Estació de França", stops: ["Tarragona", "La Selva del Camp", "Reus", "La Plana-Picamoixons", "Lleida-Pirineus"] });
    expect(stopsText(t, "Tarragona", "lleida")).toBe("LA SELVA DEL CAMP, REUS, LA PLANA-PICAMOIXONS");
    expect(stopsText(t, "Tarragona", "cercanias")).toBe("LA SELVA DEL CAMP - REUS - LA PLANA-PICAMOIXONS");
    expect(stopsText(train({ stops: [], observations: "Tren con parada en todas" }), "X", "lleida")).toBe("TREN CON PARADA EN TODAS");
  });
  it("rótulos en tres lenguas, «min» en minúscula", () => {
    expect(legendsFor("ca").destination).toEqual(["Destino", "Destinació", "DESTINATION"]);
    expect(legendsFor("").platform).toEqual(["Vía", "PLATFORM"]);
    expect(strip("m")).not.toEqual(strip("M"));
  });
});
