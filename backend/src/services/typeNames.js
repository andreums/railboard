/**
 * Nombre del tipo de tren que se aprende de una ruta del dataset.
 *
 * El tipo es el servicio ("Regional", "Media Distancia"), no el recorrido:
 * la ruta "R11 Barcelona – Portbou (per Girona)" crea el tipo R11 "Regional".
 * En cercanías y rodalies el nombre de la ruta ya es el del servicio
 * ("Cercanías Madrid C-7"), así que se conserva.
 */
export function typeNameForRoute(route = {}) {
  const network = String(route.network || "");
  const name = String(route.name || "");
  // Solo cuando el nombre de la ruta describe un recorrido ("A – B"); un nombre
  // de servicio como "Avant" se respeta aunque la red sea de Media Distancia.
  const isTrip = /\s[–-]\s/.test(name);
  if (isTrip && /regional/i.test(network)) return "Regional";
  if (isTrip && /^media distancia/i.test(network)) return "Media Distancia";
  // Alta velocidad con varias rutas bajo un mismo tipo (OUIGO): el tipo es la marca.
  if (isTrip && /alta velocidad/i.test(network) && route.typeCode) return String(route.typeCode);
  return name || String(route.code || "");
}
