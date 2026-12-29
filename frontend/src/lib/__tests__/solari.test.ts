import { describe, expect, it } from "vitest";
import type { Train } from "../api";
import { boardFrame, departuresFrame, rowCount, longDistanceCard, placeText, trainCardsOf, trainRow, trainWord } from "../solari/railboard";
import { boardBox } from "../solari/geometry";
import { renderToString } from "../solari/render";
import { DEFAULT_OPTIONS } from "../solari/def";
import { NO_PILLS } from "../solari/drum";

const train = (over: Partial<Train>): Train => ({
  id: 1, number: "21003", operator_id: null, train_type_id: null, type_code: "C-3", origin: "Aranjuez", destination: "El Escorial",
  stops: [], scheduled_time: "15:02", expected_time: "15:02", platform: "2", sector: "", status: "Scheduled", ...over,
});
const now = new Date(2026, 11, 12, 14, 0);
// Antes de las salidas de ejemplo: sin hora fija, el orden depende de cuándo se ejecute la prueba.
const morning = new Date(2026, 11, 12, 9, 0);

describe("placeText", () => {
  it("pasa a mayúsculas sin tildes y conserva la Ñ", () => {
    expect(placeText("Alcalá de Henares")).toBe("ALCALA DE");
    expect(placeText("Peñalara")).toBe("PEÑALARA");
  });
  it("corta en la última palabra completa que cabe en doce paletas", () => {
    expect(placeText("Guadalajara")).toBe("GUADALAJARA");
    expect(placeText("Fuenlabrada Central")).toBe("FUENLABRADA");
    expect(placeText("Villalbadeguadarrama")).toBe("VILLALBADEGU");
  });
});

describe("trainWord", () => {
  it("rotula «TRANVIA» cualquier línea de Cercanías, como en la época del panel", () => {
    for (const type_code of ["C-1", "C-8", "C-10", "C-4a", "R2", "CERC"]) expect(trainWord({ type_code })).toBe("TRANVIA");
    expect(trainWord({ type_code: "", type_name: "Cercanías" })).toBe("TRANVIA");
  });
  it("o «CERC», si el display lo elige", () => {
    expect(trainWord({ type_code: "C-8" }, "CERC")).toBe("CERC");
  });
  it("deja los demás productos por su nombre", () => {
    expect(trainWord({ type_code: "MD" })).toBe("MEDIA DISTANCIA");
    expect(trainWord({ type_code: "EMD" })).toBe("EUROMED");
    expect(trainWord({ type_code: "AVE" })).toBe("AVE");
  });
});

describe("trainRow", () => {
  it("lleva la hora a salida en modo salidas y a llegada en modo llegadas", () => {
    expect(trainRow(train({}), { mode: "departures", station: "Chamartín", now })).toMatchObject({ t: "TRANVIA", o: "ARANJUEZ", a: "", d: "EL ESCORIAL", s: "15:02", v: "2", l: "" });
    expect(trainRow(train({}), { mode: "arrivals", station: "Chamartín", now })).toMatchObject({ a: "15:02", s: "" });
  });
  it("un tren que termina aquí no tiene destino y su hora es de llegada", () => {
    expect(trainRow(train({ destination: "Chamartín" }), { mode: "mixed", station: "Chamartín", now })).toMatchObject({ a: "15:02", d: "", s: "" });
  });
  it("deja en blanco la procedencia de un tren que sale de aquí y la vía sin asignar", () => {
    const row = trainRow(train({ origin: "Chamartín", platform: "-" }), { mode: "departures", station: "CHAMARTIN", now });
    expect(row.o).toBe("");
    expect(row.v).toBe("");
  });
  it("hace parpadear las luces al embarcar o a tres minutos de salir", () => {
    expect(trainRow(train({ status: "Boarding" }), { mode: "departures", now }).l).toBe("*");
    expect(trainRow(train({ scheduled_time: "14:02", expected_time: "14:02" }), { mode: "departures", now }).l).toBe("*");
    expect(trainRow(train({ scheduled_time: "14:10", expected_time: "14:10" }), { mode: "departures", now }).l).toBe("");
    expect(trainRow(train({ scheduled_time: "00:01", expected_time: "00:01" }), { mode: "departures", now: new Date(2026, 11, 12, 23, 59) }).l).toBe("*");
  });
});

describe("boardFrame", () => {
  it("tiene siempre ocho filas y omite los cancelados", () => {
    const frame = boardFrame([train({}), train({ id: 2, status: "Cancelled" })], { mode: "departures", now });
    expect(frame.rows).toHaveLength(8);
    expect(frame.rows[0].d).toBe("EL ESCORIAL");
    expect(frame.rows[1]).toEqual({});
  });
  it("se dibuja con las paletas de la fila", () => {
    const svg = renderToString("cercanias", boardFrame([train({})], { mode: "departures", now }), { ...DEFAULT_OPTIONS, framed: true }, NO_PILLS);
    expect(svg).toContain("CERCANIAS");
    expect(svg).toContain(">E</text>");
    expect(svg).toContain(">5</text>");
    expect(svg).toContain(">2</text>");
  });
});

describe("departuresFrame (largo recorrido)", () => {
  const ld = (i: number, over: Partial<Train> = {}) =>
    train({ id: i, type_code: "TALGO", destination: `Destino ${i}`, scheduled_time: `${String(10 + i).padStart(2, "0")}:00`, platform: String(i), ...over });
  it("lleva la hora a «salida» (h), deja «por» en blanco y rotula el tren tal cual", () => {
    const row = departuresFrame([ld(1, { type_code: "RAP. ARAGON", destination: "Canfranc" })], { now }).rows[0];
    expect(row).toMatchObject({ t: "RAP. ARAGON", d: "CANFRANC", p: "", h: "11:00", v: "1" });
  });
  it("solo salidas: omite los trenes que terminan aquí y los cancelados", () => {
    const rows = [ld(1, { destination: "Chamartín" }), ld(2, { status: "Cancelled" }), ld(3)];
    expect(departuresFrame(rows, { station: "Chamartín", now }).rows[0].d).toBe("DESTINO 3");
  });
  it("el segundo panel del par sigue con los trenes del primero", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ld(i + 1));
    expect(departuresFrame(rows, { now }).rows[7].d).toBe("DESTINO 8");
    const second = departuresFrame(rows, { now, skip: 8 });
    expect(second.rows[0].d).toBe("DESTINO 9");
    expect(second.rows[4]).toEqual({});
  });
  it("cada panel mide 285 de ancho, como en la instalación", () => {
    expect(boardBox("largo").width).toBeCloseTo(285, 5);
  });
});

describe("columna «tren» del largo recorrido", () => {
  const talgo = { type_code: "Talgo", type_name: "Talgo", type_logo: "/uploads/talgo.png" };
  it("rotula el tipo como texto por defecto", () => {
    expect(longDistanceCard(talgo)).toBe("TALGO");
  });
  it("con imágenes, usa el logo del tipo; sin logo, lo rotula", () => {
    expect(longDistanceCard(talgo, "image", (p) => `http://x${p}`)).toBe("TALGO@logo:http://x/uploads/talgo.png");
    expect(longDistanceCard({ ...talgo, type_logo: null }, "image")).toBe("TALGO");
  });
  it("dibuja la placa clara con la imagen", () => {
    const frame = departuresFrame([train({ ...talgo, destination: "Hendaya" })], { now, cards: "image" });
    const svg = renderToString("largo", frame, DEFAULT_OPTIONS, NO_PILLS);
    expect(svg).toContain('href="/uploads/talgo.png"');
    expect(svg).toContain("#efece1");
    expect(svg).not.toContain(">TALGO</text>");
  });
  it("lee la opción de la URL o la configuración", () => {
    expect(trainCardsOf("imagen")).toBe("image");
    expect(trainCardsOf("image")).toBe("image");
    expect(trainCardsOf(undefined)).toBe("text");
  });
});

describe("orden por hora en los paneles de paletas", () => {
  const at = (scheduled_time: string, i: number) => train({ id: i, scheduled_time, expected_time: scheduled_time, destination: scheduled_time });
  it("ordena por hora y deja los que van tarde en su puesto; una hora muy pasada va al final", () => {
    const rows = ["15:35", "15:38", "16:33", "17:15", "05:58", "14:36", "14:38", "14:42", "14:49", "14:52"].map(at);
    const now = new Date(2026, 11, 12, 15, 32);
    const first = departuresFrame(rows, { now }).rows.map((r) => r.h);
    const second = departuresFrame(rows, { now, skip: 8 }).rows.map((r) => r.h).filter(Boolean);
    expect([...first, ...second]).toEqual(["14:36", "14:38", "14:42", "14:49", "14:52", "15:35", "15:38", "16:33", "17:15", "05:58"]);
  });
  it("pasada la medianoche, los de madrugada van detrás de los de la noche", () => {
    const rows = ["00:20", "23:50", "23:40"].map(at);
    const now = new Date(2026, 11, 12, 23, 45);
    expect(boardFrame(rows, { mode: "departures", now }).rows.slice(0, 3).map((r) => r.s)).toEqual(["23:40", "23:50", "00:20"]);
  });
});

describe("una o dos filas, llegadas o salidas", () => {
  const mk = (n: number, destination: string, origin: string, time: string) => ({ id: n, number: String(n), origin, destination, scheduled_time: time, expected_time: time, platform: "3", sector: "", status: "Scheduled", stops: [], type_code: "ALVIA", type_name: "Alvia" }) as never;
  const trains = [mk(1, "Madrid", "Sevilla", "10:00"), mk(2, "Cádiz", "Madrid", "10:10"), mk(3, "Bilbao", "Sevilla", "10:20")];
  it("rowCount solo admite 1, 2 u 8", () => {
    expect([rowCount(1), rowCount("2"), rowCount(3), rowCount(undefined), rowCount("x")]).toEqual([1, 2, 8, 8, 8]);
  });
  it("el panel de Cercanías devuelve las filas pedidas", () => {
    expect(boardFrame(trains, { mode: "departures", station: "Sevilla", rows: 1 }).rows).toHaveLength(1);
    expect(boardFrame(trains, { mode: "departures", station: "Sevilla", rows: 2 }).rows).toHaveLength(2);
    expect(boardFrame(trains, { mode: "departures", station: "Sevilla" }).rows).toHaveLength(8);
  });
  it("largo recorrido: salidas por destino, llegadas por procedencia", () => {
    const dep = departuresFrame(trains, { station: "Sevilla", rows: 2, now: morning });
    expect(dep.rows.map((r) => r.d)).toEqual(["MADRID", "CADIZ"]);
    // Llegadas a Sevilla: solo el que viene de Madrid (los otros salen de aquí).
    const arr = departuresFrame(trains, { station: "Sevilla", rows: 2, arrivals: true, now: morning });
    expect(arr.rows[0].d).toBe("MADRID");
    expect(arr.rows[1]).toEqual({});
  });
  it("largo recorrido mixto: los que terminan aquí son llegadas con su procedencia", () => {
    const mixed = departuresFrame([...trains, mk(4, "Sevilla", "Huelva", "10:05")], { station: "Sevilla", rows: 8, mixed: true, now: morning });
    expect(mixed.rows.slice(0, 4).map((r) => [r.h, r.p, r.d])).toEqual([
      ["10:00", "SALIDA", "MADRID"],
      ["10:05", "LLEGADA", "HUELVA"],
      ["10:10", "SALIDA", "CADIZ"],
      ["10:20", "SALIDA", "BILBAO"],
    ]);
  });
});

describe("columna «tren» con número y tipo (maquetas)", () => {
  it("pone la CV y el material", () => {
    expect(trainCardsOf("number")).toBe("number");
    expect(longDistanceCard({ number: "90", type_code: "1900", type_name: "1900", type_logo: null }, "number")).toBe("90 1900");
    // Sin tipo: el material de observaciones, no «TREN».
    expect(longDistanceCard({ number: "26", type_code: "", type_name: "Tren", type_logo: null, observations: "Material: 269" }, "number")).toBe("26 269");
  });
});

describe("render con filas y rótulos propios", () => {
  it("una fila es más baja que ocho, y las llegadas cambian los rótulos", () => {
    const frame = { rows: [{}] };
    const svg1 = renderToString("largo", frame, { ...DEFAULT_OPTIONS, rows: 1 }, NO_PILLS);
    const svg8 = renderToString("largo", { rows: [] }, DEFAULT_OPTIONS, NO_PILLS);
    const h = (x: string) => Number(/height="([\d.]+)"/.exec(x)![1]);
    expect(h(svg1)).toBeLessThan(h(svg8));
    expect(renderToString("largo", frame, { ...DEFAULT_OPTIONS, rows: 2, legends: { d: "procedencia", h: "llegada" } }, NO_PILLS)).toContain("procedencia");
    expect(svg8).toContain("destino");
  });
});
