import { describe, it, expect } from "vitest";
import { numberToWords, spokenNumbers } from "../spokenNumbers";

describe("números en palabras para la megafonía", () => {
  it("castellano", () => {
    expect(numberToWords(11213, "es")).toBe("once mil doscientos trece");
    expect(numberToWords(3104, "es")).toBe("tres mil ciento cuatro");
    expect(numberToWords(21000, "es")).toBe("veintiún mil");
    expect(numberToWords(31500, "es")).toBe("treinta y un mil quinientos");
    expect(numberToWords(101001, "es")).toBe("ciento un mil uno");
    expect(numberToWords(1100, "es")).toBe("mil cien");
    expect(numberToWords(77777, "es")).toBe("setenta y siete mil setecientos setenta y siete");
  });
  it("catalán y valenciano", () => {
    expect(numberToWords(11213, "ca")).toBe("onze mil dos-cents tretze");
    expect(numberToWords(28456, "ca")).toBe("vint-i-vuit mil quatre-cents cinquanta-sis");
    expect(numberToWords(18080, "va")).toBe("devuit mil huitanta");
  });
  it("gallego, inglés, francés y euskera", () => {
    expect(numberToWords(11213, "gl")).toBe("once mil douscentos trece");
    expect(numberToWords(11213, "en")).toBe("eleven thousand two hundred thirteen");
    expect(numberToWords(11213, "fr")).toBe("onze mille deux cent treize");
    expect(numberToWords(80200, "fr")).toBe("quatre-vingt mille deux cents");
    expect(numberToWords(71091, "fr")).toBe("soixante et onze mille quatre-vingt-onze");
    expect(numberToWords(11213, "eu")).toBe("hamaika mila berrehun eta hamahiru");
    expect(numberToWords(2001, "eu")).toBe("bi mila eta bat");
    expect(numberToWords(1999, "eu")).toBe("mila bederatziehun eta laurogeita hemeretzi");
  });
  it("solo cambia los números largos de un texto", () => {
    expect(spokenNumbers("AVE 03104, vía 2, demora de 9 minutos, a las 13 horas.", "es")).toBe(
      "AVE tres mil ciento cuatro, vía 2, demora de 9 minutos, a las 13 horas.",
    );
    expect(spokenNumbers("Tren 11213", "xx")).toBe("Tren 11213");
  });
});

describe("números con separadores", () => {
  it("no toca horas ni cifras con puntos", () => {
    expect(spokenNumbers("Salida a las 13:00, aforo 1.2345", "es")).toBe("Salida a las 13:00, aforo 1.2345");
    expect(spokenNumbers("Tren 11213.", "es")).toBe("Tren once mil doscientos trece.");
  });
});
