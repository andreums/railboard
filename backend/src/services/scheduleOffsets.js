/**
 * Hora (en minutos desde ahora) para un tren generado al azar.
 *
 * Antes era "último de la línea + frecuencia" con un tope de 240 min, así que con
 * frecuencias largas (MD, Euromed…) todos chocaban con el tope y salían a la misma
 * hora. Ahora:
 *  - se respeta la frecuencia de la línea (último + frecuencia ± un poco);
 *  - si eso cae fuera de la ventana visible o choca con otro tren, se busca un
 *    hueco libre en la ventana (separado de los de su línea y de los demás);
 *  - nunca se fuerzan dos trenes al mismo minuto.
 */
export function pickScheduledOffset({
  sameLine = [],
  others = [],
  headwayMin = 30,
  windowMin = 180,
  minGapMin = 2,
  rand = Math.random,
} = {}) {
  const randInt = (a, b) => Math.floor(rand() * (b - a + 1)) + a;
  const headway = Math.max(3, Number(headwayMin) || 30);
  const lineGap = Math.max(3, Math.round(headway * 0.6));
  const taken = [...sameLine, ...others];
  const free = (m) =>
    m >= 3 &&
    sameLine.every((o) => Math.abs(o - m) >= lineGap) &&
    taken.every((o) => Math.abs(o - m) >= minGapMin);

  // 1) Siguiente de su línea según la frecuencia
  const jitter = Math.max(1, Math.round(Math.min(5, headway * 0.15)));
  const last = sameLine.length ? Math.max(...sameLine) : randInt(2, Math.min(headway, 20));
  const natural = last + (sameLine.length ? headway : 0) + randInt(-jitter, jitter);
  if (natural <= windowMin && free(natural)) return natural;

  // 2) Hueco libre dentro de la ventana
  for (let i = 0; i < 60; i++) {
    const m = randInt(3, windowMin);
    if (free(m)) return m;
  }

  // 3) Sin hueco: detrás del último de su línea (sin tope, aunque sea más tarde)
  let m = Math.max(natural, 3);
  while (!taken.every((o) => Math.abs(o - m) >= minGapMin)) m += minGapMin;
  return m;
}
