/**
 * Números en palabras para la megafonía: algunos motores de voz leen «11213» cifra a cifra
 * («uno uno dos uno tres»). Se dicen como número: «once mil doscientos trece».
 * Cubre de 0 a 999 999 en castellano, catalán, valenciano, gallego, inglés, francés y euskera.
 */

type Speller = (n: number) => string;

// ── Castellano ──────────────────────────────────────────────────────────────
const ES_0_29 = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const ES_TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES_HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
function es999(n: number): string {
  if (n === 100) return "cien";
  const h = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(ES_HUNDREDS[h]);
  if (r) parts.push(r < 30 ? ES_0_29[r] : ES_TENS[Math.floor(r / 10)] + (r % 10 ? ` y ${ES_0_29[r % 10]}` : ""));
  return parts.join(" ");
}
const es: Speller = (n) => {
  if (n === 0) return "cero";
  const k = Math.floor(n / 1000), r = n % 1000;
  // «uno» delante de «mil» se apocopa: «veintiún mil», «treinta y un mil».
  const thousands = k === 0 ? "" : k === 1 ? "mil" : `${es999(k).replace(/uno$/, "ún").replace(/ ún$/, " un")} mil`;
  return [thousands, r ? es999(r) : ""].filter(Boolean).join(" ");
};

// ── Catalán (y valenciano) ──────────────────────────────────────────────────
const CA_0_19 = ["zero", "u", "dos", "tres", "quatre", "cinc", "sis", "set", "vuit", "nou", "deu", "onze", "dotze", "tretze", "catorze", "quinze", "setze", "disset", "divuit", "dinou"];
const CA_TENS = ["", "", "vint", "trenta", "quaranta", "cinquanta", "seixanta", "setanta", "vuitanta", "noranta"];
function ca99(n: number, units: string[], tens: string[]): string {
  if (n < 20) return units[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (!u) return tens[t];
  return t === 2 ? `${tens[2]}-i-${units[u]}` : `${tens[t]}-${units[u]}`;
}
function ca999(n: number, units: string[], tens: string[]): string {
  const h = Math.floor(n / 100), r = n % 100;
  const hundreds = h === 0 ? "" : h === 1 ? "cent" : `${units[h]}-cents`;
  return [hundreds, r ? ca99(r, units, tens) : ""].filter(Boolean).join(" ");
}
const catalan = (units: string[], tens: string[]): Speller => (n) => {
  if (n === 0) return units[0];
  const k = Math.floor(n / 1000), r = n % 1000;
  const thousands = k === 0 ? "" : k === 1 ? "mil" : `${ca999(k, units, tens)} mil`;
  return [thousands, r ? ca999(r, units, tens) : ""].filter(Boolean).join(" ");
};
const ca = catalan(CA_0_19, CA_TENS);
const VA_0_19 = ["zero", "u", "dos", "tres", "quatre", "cinc", "sis", "set", "huit", "nou", "deu", "onze", "dotze", "tretze", "catorze", "quinze", "setze", "dèsset", "devuit", "dènou"];
const VA_TENS = ["", "", "vint", "trenta", "quaranta", "cinquanta", "seixanta", "setanta", "huitanta", "noranta"];
const va = catalan(VA_0_19, VA_TENS);

// ── Gallego ─────────────────────────────────────────────────────────────────
const GL_0_19 = ["cero", "un", "dous", "tres", "catro", "cinco", "seis", "sete", "oito", "nove", "dez", "once", "doce", "trece", "catorce", "quince", "dezaseis", "dezasete", "dezaoito", "dezanove"];
const GL_TENS = ["", "", "vinte", "trinta", "corenta", "cincuenta", "sesenta", "setenta", "oitenta", "noventa"];
const GL_HUNDREDS = ["", "cento", "douscentos", "trescentos", "catrocentos", "cincocentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function gl999(n: number): string {
  if (n === 100) return "cen";
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r === 0 ? "" : r < 20 ? GL_0_19[r] : GL_TENS[Math.floor(r / 10)] + (r % 10 ? ` e ${GL_0_19[r % 10]}` : "");
  return [h ? GL_HUNDREDS[h] : "", rest].filter(Boolean).join(" ");
}
const gl: Speller = (n) => {
  if (n === 0) return "cero";
  const k = Math.floor(n / 1000), r = n % 1000;
  const thousands = k === 0 ? "" : k === 1 ? "mil" : `${gl999(k)} mil`;
  return [thousands, r ? gl999(r) : ""].filter(Boolean).join(" ");
};

// ── Inglés ──────────────────────────────────────────────────────────────────
const EN_0_19 = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function en999(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r === 0 ? "" : r < 20 ? EN_0_19[r] : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_0_19[r % 10]}` : "");
  return [h ? `${EN_0_19[h]} hundred` : "", rest].filter(Boolean).join(" ");
}
const en: Speller = (n) => {
  if (n === 0) return "zero";
  const k = Math.floor(n / 1000), r = n % 1000;
  return [k ? `${en999(k)} thousand` : "", r ? en999(r) : ""].filter(Boolean).join(" ");
};

// ── Francés ─────────────────────────────────────────────────────────────────
const FR_0_16 = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
function fr99(n: number): string {
  if (n <= 16) return FR_0_16[n];
  if (n < 20) return `dix-${FR_0_16[n - 10]}`;
  const tensWord = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
  if (n < 70) {
    const t = Math.floor(n / 10), u = n % 10;
    return u === 0 ? tensWord[t] : u === 1 ? `${tensWord[t]} et un` : `${tensWord[t]}-${FR_0_16[u]}`;
  }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${fr99(n - 60)}`;
  return n === 80 ? "quatre-vingts" : `quatre-vingt-${fr99(n - 80)}`;
}
function fr999(n: number, final = true): string {
  const h = Math.floor(n / 100), r = n % 100;
  // «deux cents» lleva -s solo si cierra el número; «deux cent treize», «deux cent mille».
  const hundreds = h === 0 ? "" : h === 1 ? "cent" : `${FR_0_16[h]} cent${r === 0 && final ? "s" : ""}`;
  return [hundreds, r ? fr99(r) : ""].filter(Boolean).join(" ");
}
const fr: Speller = (n) => {
  if (n === 0) return "zéro";
  const k = Math.floor(n / 1000), r = n % 1000;
  const thousands = k === 0 ? "" : k === 1 ? "mille" : `${fr999(k, false).replace(/quatre-vingts$/, "quatre-vingt")} mille`;
  return [thousands, r ? fr999(r) : ""].filter(Boolean).join(" ");
};

// ── Euskera (vigesimal) ─────────────────────────────────────────────────────
const EU_0_19 = ["zero", "bat", "bi", "hiru", "lau", "bost", "sei", "zazpi", "zortzi", "bederatzi", "hamar", "hamaika", "hamabi", "hamahiru", "hamalau", "hamabost", "hamasei", "hamazazpi", "hemezortzi", "hemeretzi"];
const EU_SCORES = ["", "hogei", "berrogei", "hirurogei", "laurogei"];
function eu99(n: number): string {
  if (n < 20) return EU_0_19[n];
  const s = Math.floor(n / 20), r = n % 20;
  return r ? `${EU_SCORES[s]}ta ${EU_0_19[r]}` : EU_SCORES[s];
}
const EU_HUNDREDS = ["", "ehun", "berrehun", "hirurehun", "laurehun", "bostehun", "seiehun", "zazpiehun", "zortziehun", "bederatziehun"];
function eu999(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return eu99(r);
  return r ? `${EU_HUNDREDS[h]} eta ${eu99(r)}` : EU_HUNDREDS[h];
}
const eu: Speller = (n) => {
  if (n === 0) return "zero";
  const k = Math.floor(n / 1000), r = n % 1000;
  const thousands = k === 0 ? "" : k === 1 ? "mila" : `${eu999(k)} mila`;
  if (!r) return thousands;
  if (!thousands) return eu999(r);
  // «mila eta bat» (resto menor de cien o centenas justas); si no, sin «eta»: «mila berrehun eta hamahiru».
  return r < 100 || r % 100 === 0 ? `${thousands} eta ${eu999(r)}` : `${thousands} ${eu999(r)}`;
};

const SPELLERS: Record<string, Speller> = { es, ca, va, gl, en, fr, eu };

/** Número entero en palabras (0–999 999); null si no se sabe decir en ese idioma. */
export function numberToWords(n: number, language = "es"): string | null {
  const speller = SPELLERS[language];
  if (!speller || !Number.isInteger(n) || n < 0 || n > 999_999) return null;
  return speller(n);
}

/**
 * Sustituye en un texto los números de 4 a 6 cifras (números de tren) por palabras.
 * Los cortos (vía 2, 9 minutos, 13 horas) se dejan: el motor de voz ya los lee bien.
 * Los ceros a la izquierda no se dicen («03104» → «tres mil ciento cuatro»).
 */
export function spokenNumbers(text: string, language = "es"): string {
  return text.replace(/(?<!\d)(?<!\d[.,:])\d{4,6}(?!\d)(?![.,:]\d)/g, (m) => numberToWords(Number(m), language) ?? m);
}
