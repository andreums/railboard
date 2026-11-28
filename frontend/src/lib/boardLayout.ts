/**
 * Geometría del panel de salidas/llegadas.
 *
 * Proporciones de un panel de estación estándar (medidas de referencia del
 * panel público de ADIF, tamaño de letra "normal"): la pantalla se divide en
 * líneas de igual altura (cabecera = 1 línea, cada tren = 1 línea), y TODAS
 * las columnas se expresan en % del ancho total para que cabecera y filas
 * queden alineadas verticalmente.
 *
 * Todos los anchos devueltos son % del ancho del panel; las alturas, % del
 * alto del panel.
 */
export type BoardLayout = {
  trainRows: number;
  /** Altura de cada línea (cabecera y trenes), % del alto disponible. */
  lineHeight: number;
  col: {
    time: number;
    station: number;
    margin: number;
    product: number;
    number: number;
    platform: number;
    /** Columna de información de la fila inferior (bajo producto+número+vía). */
    info: number;
  };
  header: {
    /** Bloque izquierdo de la cabecera = ancho de la columna de hora. */
    logo: number;
    title: number;
    /** Bloque derecho (reloj + leyenda "Vía"). */
    clock: number;
  };
};

/** Fracción de la fila ocupada por la línea superior (hora, destino...). */
export const UPPER = 0.6;
/** Fracción de la fila ocupada por la línea inferior (estado, paradas...). */
export const LOWER = 0.4;

export function computeBoardLayout(width: number, height: number): BoardLayout {
  const aspect = width > 0 && height > 0 ? width / height : 16 / 9;

  // Tamaño de letra: "pequeño" (1) en horizontal, "grande" (3) en vertical.
  // Pequeño: 16:9 → 9 líneas (8 trenes + cabecera). Grande: 16:9 → 7 líneas.
  const fontStep = aspect >= 1 ? 1 : 3;
  const linesAt169 = fontStep === 1 ? 9 : 7;
  const FACTOR = 9 / linesAt169;
  const trainRows = Math.max(1, Math.round(((16 / 9) * linesAt169) / aspect) - 1);
  const lineHeight = 100 / (trainRows + 1);

  const time = (11.5 - 0.33 * fontStep) * FACTOR;
  // El bloque producto+número tiene un ancho que depende de la altura de la
  // fila (los logos son de proporción fija), por eso depende del aspecto.
  const commercialId =
    ((((265 / 80) * 0.85) / 0.58) * (UPPER * lineHeight)) / aspect;
  const platform = (11 - fontStep) * FACTOR;
  const margin = 0.5;
  const station = 100 - (time + margin + commercialId + platform);

  const clock = 17 * FACTOR;

  return {
    trainRows,
    lineHeight,
    col: {
      time,
      station,
      margin,
      product: commercialId * 0.63,
      number: commercialId * 0.37,
      platform,
      info: commercialId + platform - 2 * margin,
    },
    header: {
      logo: time,
      title: 100 - (clock + time),
      clock,
    },
  };
}

export const pct = (n: number) => `${n.toFixed(4)}%`;
