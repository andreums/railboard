import type { Config } from "./api";

export type DisplayStyle = NonNullable<Config["displayStyle"]>;

/** Tipos de panel elegibles en la configuración del display. */
export const DISPLAY_STYLE_OPTIONS: { value: DisplayStyle; label: string }[] = [
  { value: "tft", label: "ADIF (pantalla actual)" },
  { value: "led", label: "LED ámbar" },
  { value: "platform_vista", label: "Monitor de vía (recorrido con desplazamiento)" },
  { value: "platform", label: "Andén (próximo tren de una vía)" },
  { value: "train_info", label: "Información de tren (recorrido)" },
  { value: "clock", label: "Reloj" },
  { value: "disruptions", label: "Incidencias" },
  { value: "bus", label: "Bus / ferri" },
  { value: "custom", label: "Tablero genérico" },
];

/** Paneles que se centran en una vía concreta (usan screenPlatform). */
export function usesScreenPlatform(style: Config["displayStyle"]): boolean {
  return style === "platform" || style === "platform_vista" || style === "train_info";
}
