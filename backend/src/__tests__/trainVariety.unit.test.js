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

import { pickBoardIndex, pickEndIndex, pickStopPattern, serviceClass } from "../services/trainVariety.js";
import { pickTrainNumber } from "../services/trainNumbers.js";

// Generador pseudoaleatorio con semilla para que estos tests sean deterministas.
const seeded = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("variedad: paradas, finales parciales y estación del display", () => {
  const stops = ["A", "B", "C", "D", "E", "F", "G", "H"];

  it("clasifica los tipos de tren", () => {
    expect(serviceClass("AVE")).toBe("fast");
    expect(serviceClass("IRYO")).toBe("fast");
    expect(serviceClass("MD")).toBe("middle");
    expect(serviceClass("C-1")).toBe("commuter");
  });

  it("Cercanías paran siempre en todas; AVE a veces son semidirectos, siempre en orden", () => {
    for (let i = 1; i <= 30; i++) expect(pickStopPattern({ stops, typeCode: "C-3", rand: seeded(i) })).toEqual(stops);
    const sizes = new Set();
    for (let i = 1; i <= 60; i++) {
      const got = pickStopPattern({ stops, typeCode: "AVE", rand: seeded(i) });
      sizes.add(got.length);
      expect(got.length).toBeGreaterThanOrEqual(1);
      expect(got).toEqual(stops.filter((s) => got.includes(s))); // mismo orden, sin repetidos
    }
    expect(sizes.size).toBeGreaterThan(2); // hay variedad de patrones
    expect(pickStopPattern({ stops: ["A", "B"], typeCode: "AVE" })).toEqual(["A", "B"]);
  });

  it("a veces el servicio es parcial: acaba en una estación intermedia, nunca antes de 2 más allá", () => {
    const ends = new Set();
    for (let i = 1; i <= 200; i++) {
      const end = pickEndIndex({ currentIndex: 0, terminalIndex: 9, typeCode: "MD", rand: seeded(i) });
      ends.add(end);
      expect(end).toBeGreaterThanOrEqual(2);
      expect(end).toBeLessThanOrEqual(9);
    }
    expect(ends.has(9)).toBe(true);
    expect([...ends].filter((e) => e < 9).length).toBeGreaterThan(1);
    // sentido contrario
    for (let i = 1; i <= 100; i++) {
      const end = pickEndIndex({ currentIndex: 9, terminalIndex: 0, typeCode: "MD", rand: seeded(i) });
      expect(end).toBeLessThanOrEqual(7);
    }
    // el terminal intermedio definido en la ruta sigue funcionando
    expect(pickEndIndex({ currentIndex: 0, terminalIndex: 9, turnbackIndexes: [4], turnbackChance: 1, typeCode: "R15" })).toBe(4);
  });

  it("la estación del display se reparte por la ruta y respeta la región", () => {
    const seen = new Set();
    for (let i = 1; i <= 100; i++) seen.add(pickBoardIndex({ stationCount: 10, rand: seeded(i) }));
    expect(seen.size).toBeGreaterThan(5);
    for (let i = 1; i <= 50; i++) expect([3, 4, 5]).toContain(pickBoardIndex({ stationCount: 10, regionIndexes: [3, 4, 5], rand: seeded(i) }));
  });
});

describe("variedad: operadores (liberalización)", () => {
  it("Iryo y Ouigo aparecen sin que Renfe desaparezca, y un operador repetido en el panel pesa menos", () => {
    const routes = [
      ...Array.from({ length: 100 }, (_, i) => ({ code: `R${i}`, operator: "Renfe", stations: ["X", `D${i}`] })),
      ...Array.from({ length: 5 }, (_, i) => ({ code: `I${i}`, operator: "Iryo", stations: ["X", `ID${i}`] })),
      ...Array.from({ length: 5 }, (_, i) => ({ code: `O${i}`, operator: "Ouigo", stations: ["X", `OD${i}`] })),
    ];
    const w = routeWeights(routes, [], (r) => r.code, "X", (r) => r.operator);
    const total = w.reduce((a, b) => a + b, 0);
    const share = (op) => routes.reduce((acc, r, i) => acc + (r.operator === op ? w[i] : 0), 0) / total;
    expect(share("Iryo")).toBeGreaterThan(0.1);
    expect(share("Ouigo")).toBeGreaterThan(0.1);
    expect(share("Renfe")).toBeGreaterThan(0.5);
    expect(share("Renfe")).toBeLessThan(0.8);
    const busy = routeWeights(routes, Array.from({ length: 10 }, () => ({ operator_name: "Renfe" })), (r) => r.code, "X", (r) => r.operator);
    const busyTotal = busy.reduce((a, b) => a + b, 0);
    const busyRenfe = routes.reduce((acc, r, i) => acc + (r.operator === "Renfe" ? busy[i] : 0), 0) / busyTotal;
    expect(busyRenfe).toBeLessThan(share("Renfe"));
  });

  it("con un solo operador el reparto no cambia", () => {
    const routes = [{ code: "A", operator: "Renfe", stations: ["X", "P"] }, { code: "B", operator: "Renfe", stations: ["X", "Q"] }];
    expect(routeWeights(routes, [], (r) => r.code, "X", (r) => r.operator)).toEqual(routeWeights(routes, [], (r) => r.code, "X"));
  });
});

describe("variedad: números de tren", () => {
  const seeds = ["18021", "18031", "18041", "18051"];
  it("no arranca siempre con los mismos números de referencia", () => {
    const first = new Set();
    for (let i = 1; i <= 40; i++) first.add(pickTrainNumber(seeds, new Set(), seeded(i)));
    expect(first.size).toBeGreaterThan(15);
  });
  it("dos tandas seguidas comparten muy pocos números y nunca repite dentro de una", () => {
    const batch = (seed) => {
      const rng = seeded(seed), used = new Set(), out = [];
      for (let i = 0; i < 15; i++) { const n = pickTrainNumber(seeds, used, rng); used.add(n); out.push(n); }
      return out;
    };
    const a = batch(1), b = batch(2);
    expect(new Set(a).size).toBe(15);
    expect(b.filter((n) => a.includes(n)).length / 15).toBeLessThan(0.35);
  });
  it("conserva la anchura y la paridad de la serie", () => {
    for (let i = 1; i <= 50; i++) {
      const n = pickTrainNumber(seeds, new Set(), seeded(i));
      expect(n).toHaveLength(5);
      expect(Number(n) % 2).toBe(Number(seeds[0]) % 2);
    }
  });
});
