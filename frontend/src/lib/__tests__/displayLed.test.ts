import { describe, it, expect } from "vitest";
import { abbreviateStation, ledText, productText } from "../../pages/DisplayLed";

describe("LED board text", () => {
  it("uppercases without accents but keeps Ñ and Ç", () => {
    expect(ledText("València Cañada França")).toBe("VALENCIA CAÑADA FRANÇA");
  });
  it("shortens long station names like the real board", () => {
    expect(abbreviateStation("València Estació del Nord")).toBe("VALENCIA NORD");
    expect(abbreviateStation("València Joaquín Sorolla")).toBe("VALENCIA J.SOROLLA");
    expect(abbreviateStation("Madrid Chamartín-Clara Campoamor")).toBe("MADRID CHAMARTIN");
    expect(abbreviateStation("Alcázar de San Juan")).toBe("ALCAZAR DE SAN JUAN".length <= 18 ? "ALCAZAR DE SAN JUAN" : "ALCAZAR SAN JUAN");
    expect(abbreviateStation("Valladolid-Campo Grande").length).toBeLessThanOrEqual(18);
  });
  it("uses short product labels", () => {
    expect(productText({ type_code: "INTERCITY", type_name: "Intercity" } as never, "es")).toBe("IC");
    expect(productText({ type_code: "R16", type_name: "Regional Exprés" } as never, "es")).toBe("REG.EXP");
    expect(productText({ type_code: "MA-C7", type_name: "Cercanías Madrid C-7" } as never, "ca")).toBe("RODALIA");
    expect(productText({ type_code: "AVE", type_name: "AVE" } as never, "es")).toBe("AVE");
  });
});
