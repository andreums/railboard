import { describe, it, expect } from "vitest";
import { typeNameForRoute } from "../services/typeNames.js";

describe("typeNameForRoute", () => {
  it.each([
    [{ code: "R11", name: "R11 Barcelona – Portbou (per Girona)", network: "Rodalies de Catalunya - Regionals" }, "Regional"],
    [{ code: "SA-R2", name: "Regional Cantabria R-2 Santander – Oviedo", network: "Regionales Cantabria" }, "Regional"],
    [{ code: "SE-MDHU", name: "Media Distancia Sevilla – Huelva", network: "Media Distancia Andalucía" }, "Media Distancia"],
    [{ code: "MA-C7", name: "Cercanías Madrid C-7", network: "Cercanías Madrid" }, "Cercanías Madrid C-7"],
    [{ code: "OUIGO-BCN", typeCode: "OUIGO", name: "OUIGO Madrid – Barcelona", network: "Alta Velocidad" }, "OUIGO"],
    [{ code: "IC-001", typeCode: "IC", name: "Intercity Madrid – Badajoz", network: "Larga Distancia" }, "Intercity"],
    [{ code: "HIST-EST-BCN", typeCode: "ESTRELLA", name: "Estrella Madrid – Barcelona", network: "Históricos Renfe" }, "Estrella"],
    [{ code: "AVANT", name: "Avant", network: "Media Distancia" }, "Avant"],
    [{ code: "R1", name: "R1 Rodalies Barcelona", network: "Rodalies de Catalunya" }, "R1 Rodalies Barcelona"],
  ])("%o → %s", (route, name) => expect(typeNameForRoute(route)).toBe(name));
});
