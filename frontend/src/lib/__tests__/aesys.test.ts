import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { aesysGrid, aesysStops, aesysTrain, BLOCK, BLUE, COLS, cycleLength, lineText, minutesLeft, WHITE } from "../aesys/board";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "", operator_id: null, train_type_id: null, type_code: "C6", origin: "Castelló de la Plana", destination: "València Nord",
  stops: ["La Llosa", "Les Valls", "Puçol", "El Puig", "Massalfassar"], scheduled_time: "16:53", expected_time: "16:53",
  platform: "1", sector: "", status: "Scheduled", ...over,
} as Train);

const count = (g: Uint8Array, v: number) => g.reduce((n, x) => n + (x === v ? 1 : 0), 0);

describe("teleindicador AESYS", () => {
  it("línea, paradas que quedan y minutos", () => {
    expect(lineText(train({}))).toBe("C-6");
    expect(lineText(train({ type_code: "MD" }))).toBe("MD");
    expect(aesysStops(train({}), "La Llosa")).toEqual(["LES VALLS", "PUCOL", "EL PUIG", "MASSALFASSAR", "VALENCIA NORD"]);
    expect(minutesLeft(train({}), new Date(2026, 11, 12, 16, 46, 30))).toBe(6);
  });
  it("el tren de la vía pedida, el primero que no ha salido", () => {
    const now = new Date(2026, 11, 12, 16, 40);
    const rows = [train({ id: 1, platform: "2" }), train({ id: 2, scheduled_time: "16:58", expected_time: "16:58" }), train({ id: 3, status: "Departed", scheduled_time: "16:41", expected_time: "16:41" })];
    expect(aesysTrain(rows, "1", now)?.id).toBe(2);
    expect(aesysTrain(rows, null, now)?.id).toBe(1);
  });
  it("primero la pantalla de destino; luego el bloque azul con la línea y las paradas en blanco", () => {
    const t = train({});
    const stops = aesysStops(t, "La Llosa");
    const now = new Date(2026, 11, 12, 16, 46);
    const dest = aesysGrid(t, stops, now, 1);
    expect(dest[0 * COLS + 0]).toBe(BLUE);
    expect(count(dest, WHITE)).toBeGreaterThan(100);
    const { destination } = cycleLength(stops.length);
    const first = aesysGrid(t, stops, now, destination + 0.5);
    expect(first[0 * COLS + BLOCK - 1]).toBe(BLUE);
    // La marca azul de la parada a la derecha.
    expect(first[0 * COLS + 186]).toBe(BLUE);
    expect(count(first, WHITE)).toBeGreaterThan(count(aesysGrid(t, [], now, destination + 0.5), WHITE));
  });
  it("sin tren, la hora", () => {
    expect(count(aesysGrid(null, [], new Date(2026, 11, 12, 11, 46), 0), WHITE)).toBeGreaterThan(40);
  });
});
