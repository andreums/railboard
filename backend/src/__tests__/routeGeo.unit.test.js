import { describe, it, expect } from "vitest";
import { candidatesFor, geocodeStations, tokens } from "../services/routeGeo.js";

const cat = [
  { name: "Madrid-Puerta de Atocha-Almudena Grandes", lat: 40.406, lon: -3.69 },
  { name: "Zaragoza-Delicias", lat: 41.658, lon: -0.911 },
  { name: "Barcelona-Sants", lat: 41.379, lon: 2.141 },
  { name: "Estadio", lat: 36.51, lon: -6.28 }, // Cádiz
  { name: "Estadio", lat: 43.3, lon: -2.0 }, // otro, lejano
  { name: "Cortadura", lat: 36.5, lon: -6.27 },
].map((s) => ({ ...s, toks: tokens(s.name) }));

describe("routeGeo", () => {
  it("matches dataset names to catalog names by words", () => {
    expect(candidatesFor("Madrid Puerta de Atocha", cat)).toHaveLength(1);
    expect(candidatesFor("Zaragoza Delicias", cat)[0].lat).toBeCloseTo(41.658);
  });
  it("picks the candidate closest to its neighbours", () => {
    const pts = geocodeStations(["Cortadura", "Estadio"], cat);
    expect(pts[1].lat).toBeCloseTo(36.51);
  });
  it("skips stations that are not in the catalog", () => {
    const pts = geocodeStations(["Madrid Puerta de Atocha", "Inventada", "Barcelona Sants"], cat);
    expect(pts.map((p) => p.name)).toEqual(["Madrid Puerta de Atocha", "Barcelona Sants"]);
  });
});
