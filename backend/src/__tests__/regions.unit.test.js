import { describe, it, expect } from "vitest";
import { availableGeoRegions, indexesInRegion, isGeoRegion, regionOfStation, routeStationRegions, routeTouchesRegion } from "../services/regions.js";

describe("regiones geográficas", () => {
  it("ubica una estación por su nombre y reconoce comunidades autónomas", () => {
    expect(regionOfStation("València Joaquín Sorolla")).toBe("Comunitat Valenciana");
    expect(regionOfStation("Cuenca Fernando Zóbel")).toBe("Castilla-La Mancha");
    expect(regionOfStation("Estación inventada")).toBeNull();
    // mismas palabras en otro orden (así se llaman en las rutas y en el catálogo)
    expect(regionOfStation("Alacant/Alicante Terminal")).toBe("Comunitat Valenciana");
    expect(regionOfStation("Alicante/Alacant-Terminal")).toBe("Comunitat Valenciana");
    expect(isGeoRegion("Galicia")).toBe(true);
    expect(isGeoRegion("Larga Distancia")).toBe(false);
  });

  it("una ruta pertenece a todas las regiones que atraviesa (también AVE y Media Distancia)", () => {
    const ave = { stations: ["Madrid Puerta de Atocha", "Cuenca Fernando Zóbel", "València Joaquín Sorolla"] };
    expect(routeTouchesRegion(ave, "Comunitat Valenciana")).toBe(true);
    expect(routeTouchesRegion(ave, "Castilla-La Mancha")).toBe(true);
    expect(routeTouchesRegion(ave, "Galicia")).toBe(false);
    expect(indexesInRegion(ave, "Comunitat Valenciana")).toEqual([2]);
  });

  it("una estación desconocida hereda la región de su vecina en la línea", () => {
    const line = { stations: ["València Estació del Nord", "Parada Inventada", "Otra Inventada"] };
    expect(routeStationRegions(line)).toEqual(["Comunitat Valenciana", "Comunitat Valenciana", "Comunitat Valenciana"]);
  });

  it("las estaciones de Portugal y Francia no heredan la región de la línea", () => {
    const celta = { stations: ["Vigo-Guixar", "Valença do Minho", "Viana do Castelo", "Porto Campanha - O Porto Campaña"] };
    expect(routeStationRegions(celta)).toEqual(["Galicia", null, null, null]);
    expect(indexesInRegion(celta, "Galicia")).toEqual([0]);
  });

  it("lista solo las regiones que tienen rutas", () => {
    const regions = availableGeoRegions([{ stations: ["València Estació del Nord"] }]);
    expect(regions).toEqual(["Comunitat Valenciana"]);
  });
});
