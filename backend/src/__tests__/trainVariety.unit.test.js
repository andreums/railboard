import { describe, expect, it } from "vitest";
import { pickDirection, pickPlatform, routeWeights, weightedIndex } from "../services/trainVariety.js";

const t = (over) => ({ type_code: "AVE", origin: "Madrid", destination: "León", scheduled_time: "15:00", platform: "3", ...over });
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

describe("trainVariety", () => {
  it("un destino ya repetido en el display pesa menos que uno nuevo, aunque el tipo sea distinto", () => {
    const routes = [
      { code: "AVANT-LEON", stations: ["Madrid", "Segovia", "León"] },
      { code: "AVE-VALENCIA", stations: ["Madrid", "Cuenca", "València"] },
    ];
    const here = [t({ type_code: "AVLO", destination: "León" }), t({ type_code: "AVLO", destination: "León" })];
    const [leon, valencia] = routeWeights(routes, here, (r) => (r.code.startsWith("AVANT") ? "AVANT" : "AVE"));
    expect(valencia).toBeGreaterThan(leon * 3);
  });
  it("cada destino pesa lo mismo aunque lo sirvan varias rutas, y no cuenta la propia estación", () => {
    const routes = [
      { code: "AVE-VLC", stations: ["Madrid", "Cuenca", "València"] },
      { code: "AVLO-VLC", stations: ["Madrid", "València"] },
      { code: "IRYO-VLC", stations: ["Madrid", "València"] },
      { code: "OUIGO-VLC", stations: ["Madrid", "València"] },
      { code: "AVE-LEON", stations: ["Madrid", "Valladolid", "León"] },
    ];
    const w = routeWeights(routes, [], () => "AVE", "Madrid");
    const valencia = w.slice(0, 4).reduce((a, b) => a + b, 0);
    expect(valencia).toBeCloseTo(w[4], 6);
    // Muchos trenes desde Madrid no penalizan a nadie; dos a València sí.
    const here = [t({ origin: "Madrid", destination: "València" }), t({ origin: "Madrid", destination: "València" })];
    const w2 = routeWeights(routes, here, () => "AVE", "Madrid");
    expect(w2[4]).toBeGreaterThan(w2.slice(0, 4).reduce((a, b) => a + b, 0) * 10);
  });
  it("en una estación intermedia elige el sentido hacia el extremo menos repetido", () => {
    const stations = ["Alicante", "Madrid", "Santiago"];
    const here = [t({ destination: "Alicante" }), t({ destination: "Alicante" })];
    expect(pickDirection({ stations, currentIndex: 1, existingHere: here, rand: () => 0 })).toBe(1);
    expect(pickDirection({ stations, currentIndex: 0, existingHere: here })).toBe(1);
    expect(pickDirection({ stations, currentIndex: 2, existingHere: here })).toBe(-1);
  });
  it("busca una vía libre cerca de la hora del tren", () => {
    const here = [t({ scheduled_time: "15:05", platform: "3" }), t({ scheduled_time: "15:10", platform: "2" })];
    expect(pickPlatform({ options: ["2", "3", "4"], scheduled: "15:08", existingHere: here, rand: () => 0 })).toBe("4");
    // Lejos en el tiempo, cualquiera vale.
    expect(pickPlatform({ options: ["2", "3"], scheduled: "18:00", existingHere: here, rand: () => 0 })).toBe("2");
  });
  it("si todas las vías están ocupadas, la menos usada; con una sola, esa", () => {
    const here = [t({ platform: "3" }), t({ platform: "3" }), t({ platform: "2" })];
    expect(pickPlatform({ options: ["2", "3"], scheduled: "15:00", existingHere: here, rand: () => 0 })).toBe("2");
    expect(pickPlatform({ options: ["7"], scheduled: "15:00", existingHere: here })).toBe("7");
  });
  it("weightedIndex respeta los pesos", () => {
    expect(weightedIndex([0, 1, 0], seq(0.5))).toBe(1);
    expect(weightedIndex([1, 3], seq(0.2))).toBe(0);
    expect(weightedIndex([1, 3], seq(0.3))).toBe(1);
  });
});
