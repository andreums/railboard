import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { bottomText, clockText, metroRow, destText, lineOf, metroRows, redRowText, rowText, scrollWindow, textStrip } from "../metrovalencia/board";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "", operator_id: null, train_type_id: null, type_code: "L5", origin: "Aeroport", destination: "Marítim",
  stops: [], scheduled_time: "10:51", expected_time: "10:51", platform: "2", sector: "", status: "Scheduled", ...over,
});

describe("teleindicador de Metrovalencia", () => {
  it("la línea sale del tipo de tren", () => {
    expect(lineOf({ type_code: "L5" })).toBe("5");
    expect(lineOf({ type_code: "10" })).toBe("10");
    expect(lineOf({ type_code: "MV", type_name: "Línia 3" })).toBe("3");
    expect(lineOf({ type_code: "TRAM" })).toBe("");
  });
  it("destino en 11 celdas, sin acentos, cortado por palabras", () => {
    expect(destText("Marítim")).toBe("MARITIM");
    expect(destText("Rafelbunyol")).toBe("RAFELBUNYOL");
    expect(destText("Torrent Avinguda")).toBe("TORRENT AV.");
    expect(destText("Castelló")).toBe("CASTELLO");
  });
  it("una línea: hora, línea, destino y vía en sus celdas", () => {
    const [row] = metroRows([train({})], new Date(2026, 11, 12, 10, 40));
    expect(rowText(row)).toBe("10:51 5 MARITIM    2");
    expect(rowText(row)).toHaveLength(20);
  });
  it("con retraso, la hora prevista; los dos próximos, por hora", () => {
    const rows = metroRows(
      [train({ id: 1, scheduled_time: "10:57", expected_time: "10:57", type_code: "L3", destination: "Rafelbunyol" }), train({ id: 2, scheduled_time: "10:51", expected_time: "10:54" }), train({ id: 3, scheduled_time: "11:20", expected_time: "11:20" })],
      new Date(2026, 11, 12, 10, 40),
    );
    expect(rows.map((r) => `${r.time} ${r.line} ${r.dest}`)).toEqual(["10:54 5 MARITIM", "10:57 3 RAFELBUNYOL"]);
  });
  it("reloj: el separador parpadea", () => {
    const at = new Date(Date.UTC(2026, 11, 12, 11, 40));
    expect(clockText(at, true)).toBe("12:40");
    expect(clockText(at, false)).toBe("12 40");
  });
  it("la fila parpadea si el tren se acerca", () => {
    const now = new Date(2026, 11, 12, 10, 50, 10);
    expect(metroRow(train({ scheduled_time: "10:51", expected_time: "10:51" }), now).approaching).toBe(true);
    expect(metroRow(train({ scheduled_time: "10:57", expected_time: "10:57" }), now).approaching).toBe(false);
    expect(metroRow(train({ scheduled_time: "10:57", expected_time: "10:57", status: "Boarding" }), now).approaching).toBe(true);
  });
  it("fila de debajo: avisos o, si no hay, observaciones de los trenes", () => {
    const now = new Date(2026, 11, 12, 10, 40);
    const rows = [metroRow(train({ observations: "Tren amb parada a Alboraia" }), now), metroRow(train({}), now)];
    expect(bottomText([], rows)).toBe("TREN AMB PARADA A ALBORAIA");
    expect(bottomText(["Atención a las indicaciones del tren"], rows)).toBe("ATENCION A LAS INDICACIONES DEL TREN");
  });
  it("la fila de avisos entra por la derecha", () => {
    const strip = textStrip("A");
    expect(strip).toHaveLength(6);
    expect(scrollWindow(strip, 10, 0).every((c) => c === 0)).toBe(true);
    expect(scrollWindow(strip, 10, 1)[9]).toBe(strip[0]);
  });
  it("panel rojo: cuatro trenes, «21:41 2 PATERNA»", () => {
    const rows = metroRows(
      ["21:41", "21:51", "22:01", "22:30", "22:45"].map((t, i) => train({ id: i, scheduled_time: t, expected_time: t, type_code: `L${(i % 2) + 1}`, destination: i % 2 ? "Bétera" : "Paterna" })),
      new Date(2026, 11, 12, 21, 30), 4,
    );
    expect(rows.map(redRowText)).toEqual(["21:41 1 PATERNA", "21:51 2 BETERA", "22:01 1 PATERNA", "22:30 2 BETERA"]);
  });
  it("panel rojo con reloj: el reloj abajo, y el aviso pasa una vez entre reloj y reloj", async () => {
    const { bottomRow } = await import("../../pages/DisplayMetrovalencia");
    const clock = bottomRow("", 0, "07:22", 120);
    expect(clock.slice(26, 26 + 30)).toEqual(textStrip("07:22"));
    const run = textStrip("AVIS").length + 120;
    expect(bottomRow("AVIS", 1, "07:22", 120)[119]).toBe(textStrip("AVIS")[0]);
    expect(bottomRow("AVIS", run + 5, "07:22", 120)).toEqual(clock);
  });
});
