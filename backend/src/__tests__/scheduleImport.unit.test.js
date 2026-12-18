import { describe, it, expect } from "vitest";
import { parseCsv, planImport, readSchedule } from "../services/scheduleImport.js";

// Formato de ciclo2_21oct_horarios.csv (ciclos de maqueta).
const CYCLE = `ciclo;sentido;numero_cv;tipo_material;origen;destino;estacion;orden_parada;minuto;hora
1;ida;90;1900;Sarrión;Jérica-Viver;Sarrión;1;0;11:00
1;ida;90;1900;Sarrión;Jérica-Viver;Masamagrell;2;2;11:02
1;ida;90;1900;Sarrión;Jérica-Viver;Jérica-Viver;3;4;11:04
1;ida;35;TALGO;Sarrión;Jérica-Viver;Sarrión;1;11;11:11
1;ida;35;TALGO;Sarrión;Jérica-Viver;Masamagrell;2;12;11:12
1;ida;35;TALGO;Sarrión;Jérica-Viver;Jérica-Viver;3;13;11:13
1;vuelta;64;FER;Jérica-Viver;Sarrión;Jérica-Viver;1;0;11:00
1;vuelta;64;FER;Jérica-Viver;Sarrión;Masamagrell;2;2;11:02
1;vuelta;64;FER;Jérica-Viver;Sarrión;Sarrión;3;4;11:04
`;

const stations = [
  { id: 1, name: "Sarrión" },
  { id: 2, name: "Masamagrell" },
  { id: 3, name: "Jerica-Viver" }, // sin tilde: se encuentra igual
];
const trainTypes = [{ id: 7, code: "TALGO", name: "Talgo" }];

describe("parseCsv", () => {
  it("detecta el separador y respeta comillas", () => {
    expect(parseCsv('a,b\n"x, y","di ""hola"""\n')).toEqual([["a", "b"], ["x, y", 'di "hola"']]);
    expect(parseCsv("\uFEFFa;b\r\n1;2\r\n\r\n")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("readSchedule", () => {
  it("agrupa cada recorrido y calcula las paradas antes y después", () => {
    const { passes, errors } = readSchedule(CYCLE);
    expect(errors).toEqual([]);
    expect(passes).toHaveLength(9);
    const masa = passes.find((p) => p.number === "90" && p.station === "Masamagrell");
    expect(masa).toMatchObject({ time: "11:02", origin: "Sarrión", destination: "Jérica-Viver", before: [], after: [] });
    const start = passes.find((p) => p.number === "90" && p.station === "Sarrión");
    expect(start.after).toEqual(["Masamagrell"]);
  });

  it("con una columna «numero» normal no anota CV", () => {
    const { passes } = readSchedule("estacion;hora;numero\nA;10:00;03104");
    expect(passes[0].cv).toBe("");
  });

  it("exige estación, hora y número, y valida la hora", () => {
    expect(readSchedule("estacion;hora\nA;10:00").errors[0]).toMatch(/numero/);
    const { passes, errors } = readSchedule("estacion;hora;numero\nA;25:00;1\nB;9.05;2");
    expect(errors[0]).toMatch(/Línea 2/);
    expect(passes.map((p) => p.time)).toEqual(["09:05"]);
  });
});

describe("planImport", () => {
  it("en salidas no crea el paso por el destino y usa el tipo de tren si existe", () => {
    const { passes } = readSchedule(CYCLE);
    const plan = planImport(passes, { stations, trainTypes, stationModeOf: () => "departures" });
    expect(plan.trains).toHaveLength(6);
    expect(plan.skippedTerminus).toBe(3);
    expect(plan.missingStations).toEqual([]);
    const talgo = plan.trains.find((t) => t.number === "35" && t.stationName === "Sarrión");
    expect(talgo).toMatchObject({ train_type_id: 7, stops: ["Masamagrell"], scheduled_time: "11:11", observations: "CV 35" });
    const steam = plan.trains.find((t) => t.number === "90");
    expect(steam).toMatchObject({ train_type_id: null, observations: "CV 90 · Material: 1900" });
    expect(plan.unknownTypes.sort()).toEqual(["1900", "FER"]);
  });

  it("en llegadas no crea el paso por el origen", () => {
    const { passes } = readSchedule(CYCLE);
    const plan = planImport(passes, { stations, trainTypes, stationModeOf: () => "arrivals" });
    expect(plan.trains.some((t) => t.stationName === t.origin)).toBe(false);
    expect(plan.trains.find((t) => t.number === "90" && t.stationName === "Jérica-Viver").stops).toEqual(["Masamagrell"]);
  });

  it("en un panel mixto entran todos los pasos y el del destino es una llegada", () => {
    const { passes } = readSchedule(CYCLE);
    const plan = planImport(passes, { stations, trainTypes, stationModeOf: () => "mixed" });
    expect(plan.trains).toHaveLength(9);
    expect(plan.skippedTerminus).toBe(0);
    const arrival = plan.trains.find((t) => t.number === "90" && t.stationName === "Jérica-Viver");
    expect(arrival).toMatchObject({ scheduled_time: "11:04", stops: ["Masamagrell"] });
  });

  it("señala las estaciones que no existen", () => {
    const { passes } = readSchedule(CYCLE);
    const plan = planImport(passes, { stations: stations.slice(0, 2), trainTypes, stationModeOf: () => "departures" });
    expect(plan.missingStations).toEqual(["Jérica-Viver"]);
  });
});
