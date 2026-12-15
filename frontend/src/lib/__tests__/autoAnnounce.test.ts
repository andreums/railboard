import { describe, it, expect } from "vitest";
import { announcementFor, announcementKey, snapOf, type TrainSnap } from "../autoAnnounce";

const snap = (o: Partial<TrainSnap> = {}): TrainSnap => ({ status: "Scheduled", platform: "2", expected: "10:00", ...o });

describe("announcementFor", () => {
  it("no anuncia un tren que aparece por primera vez", () => {
    expect(announcementFor(undefined, snap({ status: "Boarding" }), "departures")).toBeNull();
  });

  it("no anuncia si no ha cambiado nada", () => {
    expect(announcementFor(snap(), snap(), "departures")).toBeNull();
  });

  it("embarque en salidas y en llegadas usan anuncios distintos", () => {
    expect(announcementFor(snap(), snap({ status: "Boarding" }), "departures")).toBe("boarding");
    expect(announcementFor(snap(), snap({ status: "Boarding" }), "arrivals")).toBe("at_platform");
  });

  it("cancelación y cambio de andén", () => {
    expect(announcementFor(snap(), snap({ status: "Cancelled" }), "departures")).toBe("cancelled");
    expect(announcementFor(snap({ platform: "2" }), snap({ platform: "4" }), "departures")).toBe("platform_change");
  });

  it("asignar andén por primera vez no es un cambio de andén", () => {
    expect(announcementFor(snap({ platform: "" }), snap({ platform: "3" }), "departures")).toBeNull();
  });

  it("retraso nuevo y retraso que cambia de hora", () => {
    expect(announcementFor(snap(), snap({ status: "Delayed", expected: "10:05" }), "departures")).toBe("delay");
    expect(announcementFor(snap({ status: "Delayed", expected: "10:05" }), snap({ status: "Delayed", expected: "10:12" }), "departures")).toBe("delay");
    expect(announcementFor(snap({ status: "Delayed", expected: "10:05" }), snap({ status: "Delayed", expected: "10:05" }), "departures")).toBeNull();
  });

  it("la cancelación tiene prioridad sobre el cambio de andén", () => {
    expect(announcementFor(snap({ platform: "2" }), snap({ status: "Cancelled", platform: "5" }), "departures")).toBe("cancelled");
  });
});

describe("announcementKey", () => {
  it("distingue el mismo tipo con datos distintos", () => {
    const t = { id: 7 } as never;
    expect(announcementKey(t, "delay", snap({ expected: "10:05" }))).not.toBe(announcementKey(t, "delay", snap({ expected: "10:12" })));
  });
});

import { minutesUntil, timedAnnouncementFor } from "../autoAnnounce";

describe("minutesUntil", () => {
  const at = (h: number, m: number, s = 0) => new Date(2026, 11, 13, h, m, s).getTime();

  it("calcula los minutos hasta una hora de hoy", () => {
    expect(minutesUntil("10:05", at(10, 0))).toBeCloseTo(5, 5);
    expect(minutesUntil("10:05", at(10, 4, 30))).toBeCloseTo(0.5, 5);
  });

  it("una hora ya pasada da minutos negativos", () => {
    expect(minutesUntil("10:00", at(10, 3))).toBeCloseTo(-3, 5);
  });

  it("cruza la medianoche", () => {
    expect(minutesUntil("00:10", at(23, 58))).toBeCloseTo(12, 5);
  });

  it("devuelve null con horas no válidas", () => {
    expect(minutesUntil("—", at(10, 0))).toBeNull();
    expect(minutesUntil("25:00", at(10, 0))).toBeNull();
    expect(minutesUntil(undefined, at(10, 0))).toBeNull();
  });
});

describe("timedAnnouncementFor", () => {
  it("anuncia a los 5 min al cruzar el umbral y no antes", () => {
    expect(timedAnnouncementFor(6, 5.5)).toBeNull();
    expect(timedAnnouncementFor(5.2, 4.9)).toBe("pre_departure");
  });

  it("no repite el anuncio de 5 min mientras sigue dentro de la ventana", () => {
    expect(timedAnnouncementFor(4.9, 4.7)).toBeNull();
    expect(timedAnnouncementFor(3, 2.8)).toBeNull();
  });

  it("anuncia a 1 min «va a efectuar su salida»", () => {
    expect(timedAnnouncementFor(1.2, 0.9)).toBe("ready_to_depart");
    expect(timedAnnouncementFor(0.9, 0.7)).toBeNull();
  });

  it("si la lectura salta de más de 5 a menos de 1, solo suena el de 1 min", () => {
    expect(timedAnnouncementFor(7, 0.8)).toBe("ready_to_depart");
  });

  it("al cargar la pantalla con el tren ya en la ventana, no repite avisos pasados", () => {
    expect(timedAnnouncementFor(undefined, 4.5)).toBe("pre_departure");
    expect(timedAnnouncementFor(undefined, 3)).toBeNull();
    expect(timedAnnouncementFor(undefined, 0.8)).toBe("ready_to_depart");
    expect(timedAnnouncementFor(undefined, 0.2)).toBeNull();
  });

  it("un tren que ya salió o sin hora no se anuncia", () => {
    expect(timedAnnouncementFor(1, -0.5)).toBeNull();
    expect(timedAnnouncementFor(1, null)).toBeNull();
  });
});

describe("estado «Próxima salida»", () => {
  it("al ponerlo a mano anuncia el aviso con paradas, solo en salidas", () => {
    expect(announcementFor(snap(), snap({ status: "NextDeparture" }), "departures")).toBe("pre_departure");
    expect(announcementFor(snap(), snap({ status: "NextDeparture" }), "mixed")).toBe("pre_departure");
    expect(announcementFor(snap(), snap({ status: "NextDeparture" }), "arrivals")).toBeNull();
  });

  it("no se repite mientras el tren sigue en ese estado", () => {
    expect(announcementFor(snap({ status: "NextDeparture" }), snap({ status: "NextDeparture" }), "departures")).toBeNull();
  });

  it("pasar de «Próxima salida» a embarque anuncia el embarque", () => {
    expect(announcementFor(snap({ status: "NextDeparture" }), snap({ status: "Boarding" }), "departures")).toBe("boarding");
  });

  it("el aviso a mano y el de 5 min por reloj comparten clave: no suenan dos veces", () => {
    const t = { id: 9 } as never;
    const a = snap({ status: "NextDeparture", expected: "10:00" });
    const b = snap({ status: "Scheduled", expected: "10:00" });
    expect(announcementKey(t, "pre_departure", a)).toBe(announcementKey(t, "pre_departure", b));
    expect(announcementKey(t, "pre_departure", snap({ expected: "10:10" }))).not.toBe(announcementKey(t, "pre_departure", b));
  });
});

describe("snapOf y vías sin asignar", () => {
  const train = (platform: string) => ({ status: "Scheduled", platform, expected_time: "10:00" }) as any;
  it("asignar vía a un tren que venía con «?» no es un cambio de vía", () => {
    expect(announcementFor(snapOf(train("?")), snapOf(train("3")), "departures")).toBeNull();
  });
  it("un cambio real de vía sí se anuncia", () => {
    expect(announcementFor(snapOf(train("2")), snapOf(train("3")), "departures")).toBe("platform_change");
  });
});

describe("estados «Salida inmediata» y «Entrando en vía»", () => {
  it("anuncian su mensaje al ponerse a mano, una sola vez", () => {
    expect(announcementFor(snap(), snap({ status: "ImminentDeparture" }), "departures")).toBe("imminent_departure");
    expect(announcementFor(snap({ status: "ImminentDeparture" }), snap({ status: "ImminentDeparture" }), "departures")).toBeNull();
    expect(announcementFor(snap(), snap({ status: "Arriving" }), "arrivals")).toBe("arriving");
    expect(announcementFor(snap(), snap({ status: "Arriving" }), "departures")).toBe("arriving");
  });
  it("la salida inmediata no suena en un panel de llegadas", () => {
    expect(announcementFor(snap(), snap({ status: "ImminentDeparture" }), "arrivals")).toBeNull();
  });
  it("cada anuncio lleva su propia clave", () => {
    const t = { id: 7 } as never;
    expect(announcementKey(t, "imminent_departure", snap({ status: "ImminentDeparture" }))).toBe("7|imminent_departure|ImminentDeparture");
    expect(announcementKey(t, "arriving", snap({ status: "Arriving" }))).toBe("7|arriving|Arriving");
  });
});
