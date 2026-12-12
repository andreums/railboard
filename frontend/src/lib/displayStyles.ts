import type { Config } from "./api";

export type DisplayStyle = NonNullable<Config["displayStyle"]>;

/** Tipos de panel elegibles en la configuración del display. */
export const DISPLAY_STYLE_OPTIONS: { value: DisplayStyle; label: string }[] = [
  { value: "tft", label: "ADIF (pantalla actual)" },
  { value: "led", label: "LED ámbar" },
  { value: "solari_cercanias", label: "Paletas Solari · Cercanías (Chamartín)" },
  { value: "solari_largo", label: "Paletas Solari · Salidas largo recorrido (Chamartín)" },
  { value: "adif_led", label: "LED ADIF · Teleindicador de MP Electronics" },
  { value: "ave_led", label: "LED AVE Madrid-Barcelona · Teleindicador (Lleida)" },
  { value: "page_anden", label: "PAGE Ibérica · Indicador de andén (Cercanías Madrid)" },
  { value: "page_anden_dos_vias", label: "PAGE Ibérica · Indicador de andén de dos vías" },
  { value: "page_vestibulo_2", label: "PAGE Ibérica · Vestíbulo, 2 líneas" },
  { value: "page_vestibulo_4", label: "PAGE Ibérica · Vestíbulo, 4 líneas" },
  { value: "metrovalencia", label: "Metrovalencia · Teleindicador de andén (FGV)" },
  { value: "adif_tft", label: "ADIF · Monitor TFT de salidas y llegadas (Zaragoza-Delicias o moderno)" },
  { value: "adif_anden", label: "ADIF · Indicador de andén LED (Cercanías Madrid o Lleida)" },
  { value: "aesys", label: "AESYS · Teleindicador de andén LED (Cercanías / Media Distancia)" },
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
  return style === "platform" || style === "platform_vista" || style === "train_info" || style === "page_anden" || style === "page_anden_dos_vias" || style === "aesys" || style === "adif_anden";
}
