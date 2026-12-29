import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { addMinutes, delayPatch, filterTrains, NO_FILTERS } from "../trainFilters";

const train = (id: number, over: Partial<Train>) => ({
  id, number: `${id}`, origin: "Sagunt", destination: "València", stops: [], status: "Scheduled",
  scheduled_time: "12:00", expected_time: "12:00", platform: "1", type_code: "C-5", ...over,
}) as Train;
const at = (hhmm: string) => new Date(`2026-12-29T${hhmm}:00`);

describe("lista de trenes del display", () => {
  it("filtra por operador", () => {
    const list = [train(1, { operator_name: "Renfe" }), train(2, { operator_name: "Iryo" })];
    expect(filterTrains(list, { ...NO_FILTERS, operator: "Iryo" }, at("11:00")).map((t) => t.id)).toEqual([2]);
  });

  const trains = [
    train(1, { scheduled_time: "13:00", expected_time: "13:00", destination: "Castelló" }),
    train(2, { status: "Departed" as Train["status"], scheduled_time: "11:00", expected_time: "11:00" }),
    train(3, { scheduled_time: "12:30", expected_time: "12:30", platform: "2", type_code: "AVE" }),
  ];
  const ids = (over: Partial<typeof NO_FILTERS>) => filterTrains(trains, { ...NO_FILTERS, ...over }, at("12:10")).map((t) => t.id);

  it("por defecto oculta los salidos y ordena por hora", () => expect(ids({})).toEqual([3, 1]));
  it("permite ver los salidos o todos", () => {
    expect(ids({ view: "departed" })).toEqual([2]);
    expect(ids({ view: "all" })).toHaveLength(3);
  });
  it("filtra por texto sin tildes, tipo y vía", () => {
    expect(ids({ text: "castello" })).toEqual([1]);
    expect(ids({ type: "AVE" })).toEqual([3]);
    expect(ids({ platform: "2" })).toEqual([3]);
  });
  it("suma y quita retraso sin adelantar la hora programada", () => {
    expect(delayPatch(train(4, {}), 5, at("11:50"))).toEqual({ expected_time: "12:05", status: "Delayed" });
    expect(delayPatch(train(4, { expected_time: "12:05" }), -10, at("11:50"))).toEqual({ expected_time: "12:00", status: "Scheduled" });
    expect(addMinutes("23:55", 10)).toBe("00:05");
  });
  it("un tren salido se recupera desde la hora actual", () => {
    expect(delayPatch(train(5, { status: "Departed" as Train["status"] }), 10, at("12:20"))).toEqual({ expected_time: "12:30", status: "Delayed" });
  });
});
