/**
 * Nombre del producto que se rotula en los paneles: el código del tipo (AVE, AVLO, R1, C-3…),
 * salvo las siglas que en la estación se escriben enteras, como en la megafonía.
 */
export const PRODUCT_FULL_NAMES: Record<string, string> = {
  EMD: "Euromed",
  MD: "Media Distancia",
};

/**
 * Texto del producto para un panel. `room` es lo que cabe (caracteres): si el nombre entero no cabe,
 * se deja la sigla. Sin código, el nombre del tipo.
 */
export function productLabel(code?: string | null, name?: string | null, room = Infinity): string {
  const c = String(code ?? "").trim();
  const full = PRODUCT_FULL_NAMES[c.toUpperCase()];
  if (full && full.length <= room) return full;
  return c && c !== "—" ? c : String(name ?? "").trim();
}
