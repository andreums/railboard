import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { placeText, remarkOf, tftRows } from "../adiftft/board";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "3153", operator_id: null, train_type_id: null, type_code: "AVE", type_color: "#6f2c91", origin: "Madrid-Puerta de Atocha-Almudena Grandes", destination: "Barcelona-Sants",
  stops: [], scheduled_time: "16:52", expected_time: "16:52", platform: "", sector: "", status: "Scheduled", ...over,
} as Train);

describe("monitor TFT de ADIF (Zaragoza)", () => {
  it("nombres como los escribe el monitor", () => {
    expect(placeText("Madrid-Puerta de Atocha-Almudena Grandes")).toBe("MADRID P.ATOCHA");
    expect(placeText("Barcelona-Sants")).toBe("BARCELONA SANTS");
    expect(placeText("Miraflores")).toBe("MIRAFLORES");
  });
  it("observaciones: PREV. con retraso, SUPRIMIDO, o las del tren", () => {
    expect(remarkOf(train({ expected_time: "20:30" }))).toEqual({ remark: "PREV.20:30", alert: true });
    expect(remarkOf(train({ status: "Cancelled" }))).toEqual({ remark: "SUPRIMIDO", alert: true });
    expect(remarkOf(train({ observations: "Tren adaptado" }))).toEqual({ remark: "TREN ADAPTADO", alert: false });
    expect(remarkOf(train({ expected_time: "13:31" }), "moderno").remark).toBe("ESTIMADO 13:31");
    expect(remarkOf(train({ status: "Cancelled" }), "moderno").remark).toBe("CANCELADO");
  });
  it("filas: en orden de hora, sin los salidos, con la procedencia en llegadas", () => {
    const now = new Date(2026, 11, 12, 15, 0);
    const rows = tftRows([train({ id: 2, scheduled_time: "17:45", expected_time: "17:45" }), train({ id: 1 }), train({ id: 3, status: "Departed" })], "arrivals", now);
    expect(rows.map((r) => r.id)).toEqual([1, 2]);
    expect(rows[0]!.place).toBe("MADRID P.ATOCHA");
    expect(rows[0]!.badge).toEqual({ text: "AVE", color: "#6f2c91" });
  });
});
