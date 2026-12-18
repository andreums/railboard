import { afterEach, describe, expect, it, vi } from "vitest";
import { departureOrderKey } from "../boardOrder";
import { displayFakeDaySeconds, displayNow, resetDisplayClock, setDisplayClock } from "../simClock";

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

afterEach(() => {
  resetDisplayClock();
  vi.useRealTimers();
});

describe("simClock", () => {
  it("sin reloj ficticio devuelve la hora real", () => {
    setDisplayClock({ clockMode: "real" });
    expect(Math.abs(displayNow().getTime() - Date.now())).toBeLessThan(50);
    expect(displayFakeDaySeconds()).toBeNull();
  });

  it("cuenta desde el ancla del servidor, no desde la carga de la página", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 16, 30, 0));
    const anchoredAt = Date.now() - 11 * 3600_000; // se fijó a las 00:00 hace 11 h reales
    setDisplayClock({ clockMode: "fake", clockFakeTime: "00:00:00", clockFakeStepSeconds: "1", clockFakeAnchor: `${anchoredAt}@00:00:00@1@00:00:00`, serverNow: Date.now() });
    expect(hhmm(displayNow())).toBe("11:00");
  });

  it("corrige el desfase del dispositivo con la hora del servidor", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 16, 30, 0));
    const server = Date.now() + 2 * 60_000; // el dispositivo va 2 min atrasado
    // Ancla fijada en la hora del servidor; a 15 s/s, 2 min de desfase serían 30 min.
    setDisplayClock({ clockMode: "fake", clockFakeTime: "11:00:00", clockFakeStepSeconds: "15", clockFakeAnchor: `${server}@11:00:00@15@11:00:00`, serverNow: server });
    expect(hhmm(displayNow())).toBe("11:00");
  });

  it("tras cambiar el avance sigue desde la hora del ancla, no desde la fijada", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 16, 30, 0));
    const at = Date.now() - 60_000; // hace 1 min real, a 10 s/s, marcaba las 11:10
    setDisplayClock({ clockMode: "fake", clockFakeTime: "11:00:00", clockFakeStepSeconds: "10", clockFakeAnchor: `${at}@11:10:00@10@11:00:00`, serverNow: Date.now() });
    expect(hhmm(displayNow())).toBe("11:20");
  });

  it("los paneles ordenan con la hora del display", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 16, 30, 0));
    setDisplayClock({ clockMode: "fake", clockFakeTime: "10:58:00", clockFakeStepSeconds: "1", clockFakeAnchor: `${Date.now()}@10:58:00@1@10:58:00`, serverNow: Date.now() });
    expect(departureOrderKey("11:00", "11:00")).toBe(2);
  });
});
