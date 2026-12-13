import { describe, it, expect } from "vitest";
import { announcementFor, announcementKey, type TrainSnap } from "../autoAnnounce";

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
