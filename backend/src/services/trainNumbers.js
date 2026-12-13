/**
 * Asignación de números de tren sin repetidos.
 *
 * Cada ruta trae unos pocos números de referencia (p. ej. MD: 18021, 18031,
 * 18041). Primero se usan los libres; cuando se agotan, se continúa la serie
 * con el mismo paso que tienen entre sí (10 en el ejemplo; 2 si solo difieren
 * en la paridad, que en España indica el sentido de circulación), saltando los
 * números ya en uso.
 */

const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** Paso de la serie: MCD de las diferencias; como mínimo 2 para conservar la paridad. */
export function seriesStep(numbers) {
  const values = [...new Set(numbers.map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
  if (values.length < 2) return 2;
  let step = 0;
  for (let i = 1; i < values.length; i++) step = gcd(step, values[i] - values[i - 1]);
  if (step <= 1) return 2;
  return step;
}

/**
 * Devuelve un número de tren no usado.
 * @param {string[]} routeNumbers números de referencia de la ruta
 * @param {Set<string>|string[]} used números ya presentes en el panel
 * @param {() => number} [rng] generador aleatorio en [0, 1)
 */
export function nextTrainNumber(routeNumbers, used, rng = Math.random) {
  const usedSet = used instanceof Set ? used : new Set(used);
  const seeds = (routeNumbers || []).map(String).filter((n) => /^\d+$/.test(n));

  const free = seeds.filter((n) => !usedSet.has(n));
  if (free.length) return free[Math.floor(rng() * free.length)];

  if (!seeds.length) {
    // Sin referencia: número de 5 cifras aleatorio no usado
    for (let i = 0; i < 1000; i++) {
      const n = String(10000 + Math.floor(rng() * 90000));
      if (!usedSet.has(n)) return n;
    }
    return String(10000 + Math.floor(rng() * 90000));
  }

  const width = Math.max(...seeds.map((n) => n.length));
  const max = 10 ** width;
  const step = seriesStep(seeds);
  const start = Number(seeds[Math.floor(rng() * seeds.length)]);

  // Continuar la serie hacia delante desde una semilla aleatoria
  for (let k = 1; k < 5000; k++) {
    const value = (start + step * k) % max;
    const candidate = String(value).padStart(width, "0");
    if (!usedSet.has(candidate)) return candidate;
  }
  return String(start).padStart(width, "0");
}

/**
 * Como nextTrainNumber, pero sin agotar siempre primero los pocos números de referencia de
 * la ruta (con ellos, cada panel nuevo arrancaba con los mismos): el 80 % de las veces toma
 * una posición cualquiera de la serie (semilla + paso·k, con la misma paridad y anchura).
 */
export function pickTrainNumber(routeNumbers, used, rng = Math.random) {
  const usedSet = used instanceof Set ? used : new Set(used);
  const seeds = (routeNumbers || []).map(String).filter((n) => /^\d+$/.test(n));
  if (!seeds.length) return nextTrainNumber(routeNumbers, usedSet, rng);
  const free = seeds.filter((n) => !usedSet.has(n));
  if (free.length && rng() < 0.2) return free[Math.floor(rng() * free.length)];
  const width = Math.max(...seeds.map((n) => n.length));
  const max = 10 ** width;
  const step = seriesStep(seeds);
  for (let i = 0; i < 80; i++) {
    const base = Number(seeds[Math.floor(rng() * seeds.length)]);
    const value = (base + step * (1 + Math.floor(rng() * 60))) % max;
    const candidate = String(value).padStart(width, "0");
    if (!usedSet.has(candidate)) return candidate;
  }
  return nextTrainNumber(routeNumbers, usedSet, rng);
}
