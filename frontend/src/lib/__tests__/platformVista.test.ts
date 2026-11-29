import { describe, expect, it } from "vitest";
import { journeyStops, pickPlatformTrain, withTerminus } from "../../pages/DisplayPlatformVista";
import type { Train } from "../api";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "18135", operator_id: null, train_type_id: null, origin: "", destination: "Tortosa",
  stops: [], scheduled_time: "21:03", expected_time: "21:03", platform: "11", sector: "", status: "Scheduled", ...over,
});

describe("journeyStops", () => {
  it("lee la hora delante o detrás del nombre", () => {
    expect(journeyStops(["22:25 Tarragona", "Vila-seca 22:33", "Cambrils (22:45)", "9.05 Salou"])).toEqual([
      { station: "Tarragona", time: "22:25" },
      { station: "Vila-seca", time: "22:33" },
      { station: "Cambrils", time: "22:45" },
      { station: "Salou", time: "09:05" },
    ]);
  });
  it("deja las paradas sin hora tal cual", () => {
    expect(journeyStops(["L'Hospitalet de l'Infant", { station: "L'Ametlla de Mar", time: "23:07" }])).toEqual([
      { station: "L'Hospitalet de l'Infant" },
      { station: "L'Ametlla de Mar", time: "23:07" },
    ]);
  });
});

describe("pickPlatformTrain", () => {
  const rows = [
    train({ id: 1, platform: "11", status: "Departed" }),
    train({ id: 2, platform: "-" }),
    train({ id: 3, platform: "11" }),
    train({ id: 4, platform: "12" }),
  ];
  it("elige el primer tren vivo de la vía pedida", () => {
    expect(pickPlatformTrain(rows, "11")?.id).toBe(3);
    expect(pickPlatformTrain(rows, "12")?.id).toBe(4);
  });
  it("sin vía, la próxima salida; vía sin trenes, ninguno", () => {
    expect(pickPlatformTrain(rows, "")?.id).toBe(2);
    expect(pickPlatformTrain(rows, "3")).toBeNull();
  });
});

describe("withTerminus", () => {
  it("añade el destino al final si no está", () => {
    expect(withTerminus([{ station: "Cambrils" }], "Tortosa")).toEqual([{ station: "Cambrils" }, { station: "Tortosa" }]);
  });
  it("no lo duplica (sin distinguir tildes ni mayúsculas)", () => {
    expect(withTerminus([{ station: "Cáceres", time: "23:10" }], "caceres")).toEqual([{ station: "Cáceres", time: "23:10" }]);
  });
});
