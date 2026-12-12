import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { aesysGrid, aesysStops, aesysTrain, BLOCK, BLUE, COLS, HOLD, RISE_SPEED, lineText, minutesLeft, stopName, windowTop, WHITE, wrapTwo } from "../aesys/board";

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
  it("primero el destino; luego sube y pasan las paradas con la marca", () => {
    const t = train({});
    const stops = aesysStops(t, "La Llosa");
    const now = new Date(2026, 11, 12, 16, 46);
    const dest = aesysGrid(t, stops, now, 1);
    expect(dest[0 * COLS + 0]).toBe(BLUE);
    expect(dest[10 * COLS + 186]).not.toBe(BLUE);
    const firstStop = aesysGrid(t, stops, now, HOLD.destination + 32 / RISE_SPEED + 0.2);
    expect(firstStop[0 * COLS + BLOCK - 1]).toBe(BLUE);
    expect(firstStop[0 * COLS + 186]).toBe(BLUE);
    expect(count(firstStop, WHITE)).toBeGreaterThan(60);
  });
  it("la subida: quieta en el destino, sube, y se para un momento en cada parada", () => {
    expect(windowTop(1, 3)).toBe(0);
    expect(windowTop(HOLD.destination + 0.4, 3)).toBe(16);
    expect(windowTop(HOLD.destination + 0.8 + 0.5, 3)).toBe(32);
    expect(windowTop(HOLD.destination + 0.8 + HOLD.stop + 0.4, 3)).toBe(48);
    const cycle = HOLD.destination + 3 * HOLD.stop + (32 + 3 * 32) / RISE_SPEED;
    expect(windowTop(cycle + 1, 3)).toBe(0);
  });
  it("paradas en mayúsculas sin acentos; destino en dos líneas", () => {
    expect(stopName("Virgen del Rocío")).toBe("VIRGEN DEL ROCIO");
    expect(stopName("Puçol")).toBe("PUCOL");
    expect(wrapTwo("L'HOSPITALET DE LLOBREGAT", 80)).toEqual(["L'HOSPITALET", "DE LLOBREGAT"]);
  });
  it("sin tren, la hora", () => {
    expect(count(aesysGrid(null, [], new Date(2026, 11, 12, 11, 46), 0), WHITE)).toBeGreaterThan(40);
  });
});
