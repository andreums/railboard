import { API_URL } from "./api";
import { pickVoiceForLanguage } from "./voices";
import { isOfflineVoiceURI, offlineSpeakUrl, offlineVoiceId, offlineVoices, toVoiceLike } from "./offlineVoices";

export type AnnouncePreset = {
  id: string;
  label: string;
  text: string;
};

type Trainish = {
  number?: string | null;
  type_name?: string | null;
  type_code?: string | null;
  operator_name?: string | null;
  origin?: string | null;
  destination?: string | null;
  platform?: string | null;
  sector?: string | null;
  status?: string | null;
  stops?: string[] | null;
  scheduled_time?: string | null;
  expected_time?: string | null;
  type_pre_announce?: string | null;
  operator_pre_announce?: string | null;
  station_pre_announce?: string | null;
};

const LANG_TO_BCP47: Record<string, string> = {
  es: "es-ES",
  ca: "ca-ES",
  en: "en-US",
  fr: "fr-FR",
  eu: "eu-ES",
  gl: "gl-ES",
};

export type VoiceSettings = {
  rate: number;
  pitch: number;
  volume: number;
  voiceURI: string;
};

type Configish = {
  mode?: string;
  language?: string;
  languages?: string[] | string;
  tts_rate?: string;
  tts_pitch?: string;
  tts_volume?: string;
  tts_voice?: string;
  tts_voice_map?: string;
  announce_departure?: string;
  announce_arrival?: string;
  announce_templates_map?: string;
};

/** Tipos de anuncio de un tren: cada idioma tiene una plantilla para cada uno. */
export const ANNOUNCEMENT_TYPES = ["departures", "arrivals", "approaching", "arriving", "at_platform", "standing_by", "ready_for_boarding", "boarding", "ready_to_depart", "imminent_departure", "departing", "departed", "delay", "cancelled", "platform_change", "terminates_here", "ld_departure", "ld_boarding", "ld_ready_to_depart", "ld_imminent_departure"] as const;
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number];
/** Grupos para mostrar los tipos en el admin (el primero, abierto). */
export const ANNOUNCEMENT_GROUPS: { label: string; types: AnnouncementType[] }[] = [
  { label: "Habituales", types: ["departures", "arrivals", "delay", "cancelled", "platform_change"] },
  { label: "En andén", types: ["approaching", "arriving", "at_platform", "standing_by", "ready_for_boarding", "boarding", "ready_to_depart", "imminent_departure", "departing", "departed", "terminates_here"] },
  { label: "Larga distancia", types: ["ld_departure", "ld_boarding", "ld_ready_to_depart", "ld_imminent_departure"] },
];
export const ANNOUNCEMENT_TYPE_LABELS: Record<AnnouncementType, string> = {
  departures: "Salida",
  arrivals: "Llegada",
  delay: "Retraso",
  cancelled: "Cancelación",
  platform_change: "Cambio de vía",
  approaching: "Próxima llegada",
  arriving: "Entrando en vía",
  at_platform: "En vía",
  standing_by: "Estacionado",
  ready_for_boarding: "Preparados para embarcar",
  boarding: "Embarque",
  ready_to_depart: "A punto de salir",
  imminent_departure: "Salida inmediata",
  departing: "Saliendo",
  departed: "Ha salido",
  terminates_here: "Final de recorrido",
  ld_departure: "Larga distancia · salida",
  ld_boarding: "Larga distancia · embarque",
  ld_ready_to_depart: "Larga distancia · a punto de salir",
  ld_imminent_departure: "Larga distancia · salida inmediata",
};
export type AnnouncementTemplates = Record<AnnouncementType, string>;

const DEFAULT_TEMPLATES: Record<string, AnnouncementTemplates> = {
  es: {
    departures: "{service} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.",
    arrivals: "{service} {number} procedente de {origin}, efectuará su llegada por la vía {platform}, sector {sector}.",
    delay: "{service} {number} con destino a {destination} circula con un retraso aproximado de {delay} minutos. Rogamos disculpen las molestias.",
    cancelled: "{service} {number} con destino a {destination} ha sido cancelado. Rogamos disculpen las molestias.",
    platform_change: "Cambio de vía. {service} {number} con destino a {destination} efectuará su salida por la vía {platform}.",
    approaching: "Próxima llegada: {service} {number} con destino a {destination}, por la vía {platform}, sector {sector}.",
    arriving: "{service} {number} procedente de {origin} está entrando por la vía {platform}, sector {sector}.",
    at_platform: "{service} {number} con destino a {destination} se encuentra en la vía {platform}.",
    standing_by: "Estacionado en la vía {platform}, sector {sector}, {service} {number} con destino a {destination}.",
    ready_for_boarding: "{service} {number} con destino a {destination}, vía {platform}, sector {sector}. Se ruega a los viajeros que se preparen para embarcar.",
    boarding: "{service} {number} con destino a {destination}, vía {platform}, sector {sector}. Está realizando el embarque.",
    ready_to_depart: "{service} {number} con destino a {destination}, estacionado en la vía {platform}, está a punto de efectuar su salida.",
    imminent_departure: "{service} {number} con destino a {destination} va a efectuar su salida inmediatamente.",
    departing: "{service} {number} con destino a {destination} está saliendo de la vía {platform}.",
    departed: "{service} {number} con destino a {destination} ha salido de la vía {platform}.",
    terminates_here: "{service} {number} procedente de {origin} finaliza aquí su recorrido. Rogamos a los viajeros que desembarquen.",
    ld_departure: "{service} {number} con destino a {destination}, con salida a las {time}, efectuará su salida por la vía {platform}, sector {sector}. Este tren efectúa parada en {stops}.",
    ld_boarding: "{service} {number} con destino a {destination}, con salida a las {time}. Está realizando el embarque por la vía {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number} con destino a {destination}, con salida a las {time}, estacionado en la vía {platform}, va a efectuar su salida. Rogamos a los acompañantes que abandonen el tren.",
    ld_imminent_departure: "{service} {number} con destino a {destination} va a efectuar su salida inmediatamente por la vía {platform}. Rogamos a los acompañantes que abandonen el tren.",
  },
  ca: {
    departures: "{service} {number} amb destinació a {destination}, efectuarà la seva sortida per la via {platform}, sector {sector}.",
    arrivals: "{service} {number} procedent de {origin}, efectuarà la seva arribada per la via {platform}, sector {sector}.",
    delay: "{service} {number} amb destinació a {destination} circula amb un retard aproximat de {delay} minuts. Disculpeu les molèsties.",
    cancelled: "{service} {number} amb destinació a {destination} ha estat cancel·lat. Disculpeu les molèsties.",
    platform_change: "Canvi de via. {service} {number} amb destinació a {destination} efectuarà la seva sortida per la via {platform}.",
    approaching: "Propera arribada: {service} {number} amb destinació a {destination}, per la via {platform}, sector {sector}.",
    arriving: "{service} {number} procedent de {origin} està entrant per la via {platform}, sector {sector}.",
    at_platform: "{service} {number} amb destinació a {destination} es troba a la via {platform}.",
    standing_by: "Estacionat a la via {platform}, sector {sector}, {service} {number} amb destinació a {destination}.",
    ready_for_boarding: "{service} {number} amb destinació a {destination}, via {platform}, sector {sector}. Es prega als viatgers que es preparin per pujar al tren.",
    boarding: "{service} {number} amb destinació a {destination}, via {platform}, sector {sector}. S'està efectuant l'embarcament.",
    ready_to_depart: "{service} {number} amb destinació a {destination}, estacionat a la via {platform}, està a punt d'efectuar la sortida.",
    imminent_departure: "{service} {number} amb destinació a {destination} efectuarà la sortida immediatament.",
    departing: "{service} {number} amb destinació a {destination} està sortint de la via {platform}.",
    departed: "{service} {number} amb destinació a {destination} ha sortit de la via {platform}.",
    terminates_here: "{service} {number} procedent de {origin} finalitza aquí el seu recorregut. Preguem als viatgers que baixin del tren.",
    ld_departure: "{service} {number} amb destinació a {destination}, amb sortida a les {time}, efectuarà la sortida per la via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    ld_boarding: "{service} {number} amb destinació a {destination}, amb sortida a les {time}. S'està efectuant l'embarcament per la via {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number} amb destinació a {destination}, amb sortida a les {time}, estacionat a la via {platform}, efectuarà la sortida. Preguem als acompanyants que baixin del tren.",
    ld_imminent_departure: "{service} {number} amb destinació a {destination} efectuarà la sortida immediatament per la via {platform}. Preguem als acompanyants que baixin del tren.",
  },
  en: {
    departures: "{service} {number} to {destination} will depart from platform {platform}, sector {sector}.",
    arrivals: "{service} {number} from {origin} will arrive at platform {platform}, sector {sector}.",
    delay: "{service} {number} to {destination} is running approximately {delay} minutes late. We apologise for the inconvenience.",
    cancelled: "{service} {number} to {destination} has been cancelled. We apologise for the inconvenience.",
    platform_change: "Platform change. {service} {number} to {destination} will depart from platform {platform}.",
    approaching: "The next train to arrive is {service} {number} to {destination}, at platform {platform}, sector {sector}.",
    arriving: "{service} {number} from {origin} is now arriving at platform {platform}, sector {sector}.",
    at_platform: "{service} {number} to {destination} is at platform {platform}.",
    standing_by: "Standing at platform {platform}, sector {sector}: {service} {number} to {destination}.",
    ready_for_boarding: "{service} {number} to {destination}, platform {platform}, sector {sector}. Passengers, please get ready to board.",
    boarding: "{service} {number} to {destination}, platform {platform}, sector {sector}, is now boarding.",
    ready_to_depart: "{service} {number} to {destination}, at platform {platform}, is about to depart.",
    imminent_departure: "{service} {number} to {destination} is departing immediately.",
    departing: "{service} {number} to {destination} is now departing from platform {platform}.",
    departed: "{service} {number} to {destination} has departed from platform {platform}.",
    terminates_here: "{service} {number} from {origin} terminates here. All passengers please leave the train.",
    ld_departure: "{service} {number} to {destination}, departing at {time}, will leave from platform {platform}, sector {sector}. This train calls at {stops}.",
    ld_boarding: "{service} {number} to {destination}, departing at {time}, is now boarding at platform {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number} to {destination}, departing at {time} from platform {platform}, is ready to depart. Visitors, please leave the train.",
    ld_imminent_departure: "{service} {number} to {destination} is departing immediately from platform {platform}. Visitors, please leave the train.",
  },
  fr: {
    departures: "{service} {number} à destination de {destination} partira voie {platform}, secteur {sector}.",
    arrivals: "{service} {number} en provenance de {origin} arrivera voie {platform}, secteur {sector}.",
    delay: "{service} {number} à destination de {destination} circule avec un retard d'environ {delay} minutes. Nous vous prions de nous excuser.",
    cancelled: "{service} {number} à destination de {destination} est supprimé. Nous vous prions de nous excuser.",
    platform_change: "Changement de voie. {service} {number} à destination de {destination} partira voie {platform}.",
    approaching: "Prochaine arrivée : {service} {number} à destination de {destination}, voie {platform}, secteur {sector}.",
    arriving: "{service} {number} en provenance de {origin} entre en gare voie {platform}, secteur {sector}.",
    at_platform: "{service} {number} à destination de {destination} est à quai voie {platform}.",
    standing_by: "Stationné voie {platform}, secteur {sector} : {service} {number} à destination de {destination}.",
    ready_for_boarding: "{service} {number} à destination de {destination}, voie {platform}, secteur {sector}. Les voyageurs sont priés de se préparer à monter.",
    boarding: "{service} {number} à destination de {destination}, voie {platform}, secteur {sector}. L'embarquement est en cours.",
    ready_to_depart: "{service} {number} à destination de {destination}, voie {platform}, va bientôt partir.",
    imminent_departure: "{service} {number} à destination de {destination} va partir immédiatement.",
    departing: "{service} {number} à destination de {destination} quitte la voie {platform}.",
    departed: "{service} {number} à destination de {destination} est parti de la voie {platform}.",
    terminates_here: "{service} {number} en provenance de {origin} termine ici son parcours. Tous les voyageurs sont priés de descendre.",
    ld_departure: "{service} {number} à destination de {destination}, départ à {time}, partira voie {platform}, secteur {sector}. Ce train dessert {stops}.",
    ld_boarding: "{service} {number} à destination de {destination}, départ à {time}. L'embarquement est en cours voie {platform}, secteur {sector}.",
    ld_ready_to_depart: "{service} {number} à destination de {destination}, départ à {time}, voie {platform}, va partir. Les accompagnateurs sont priés de descendre du train.",
    ld_imminent_departure: "{service} {number} à destination de {destination} va partir immédiatement de la voie {platform}. Les accompagnateurs sont priés de descendre du train.",
  },
  eu: {
    departures: "{destination} helmuga duen {service} {number} trena {platform} bidetik irtengo da, {sector} sektorean.",
    arrivals: "{origin}tik datorren {service} {number} trena {platform} bidetik iritsiko da, {sector} sektorean.",
    delay: "{destination} helmuga duen {service} {number} trenak {delay} minutu inguruko atzerapena du. Barkatu eragozpenak.",
    cancelled: "{destination} helmuga duen {service} {number} trena bertan behera geratu da. Barkatu eragozpenak.",
    platform_change: "Bide aldaketa. {destination} helmuga duen {service} {number} trena {platform} bidetik irtengo da.",
    approaching: "Hurrengo iritsiera: {destination} helmuga duen {service} {number} trena, {platform} bidetik, {sector} sektorean.",
    arriving: "{origin}tik datorren {service} {number} trena {platform} bidetik sartzen ari da, {sector} sektorean.",
    at_platform: "{destination} helmuga duen {service} {number} trena {platform} bidean dago.",
    standing_by: "{platform} bidean, {sector} sektorean: {destination} helmuga duen {service} {number} trena.",
    ready_for_boarding: "{destination} helmuga duen {service} {number} trena, {platform} bidea, {sector} sektorea. Bidaiariak, prestatu trenera igotzeko.",
    boarding: "{destination} helmuga duen {service} {number} trena, {platform} bidea, {sector} sektorea. Trenera igotzen ari dira.",
    ready_to_depart: "{platform} bidean dagoen {destination} helmuga duen {service} {number} trena irteteko zorian dago.",
    imminent_departure: "{destination} helmuga duen {service} {number} trena berehala irtengo da.",
    departing: "{destination} helmuga duen {service} {number} trena {platform} bidetik irteten ari da.",
    departed: "{destination} helmuga duen {service} {number} trena {platform} bidetik irten da.",
    terminates_here: "{origin}tik datorren {service} {number} trenak hemen amaitzen du ibilbidea. Bidaiariak, jaitsi trenetik, mesedez.",
    ld_departure: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena, {platform} bidetik irtengo da, {sector} sektorean. Tren hau {stops} geltokietan geldituko da.",
    ld_boarding: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena. Trenera igotzen ari dira {platform} bidetik, {sector} sektorean.",
    ld_ready_to_depart: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena, {platform} bidetik irtetear dago. Lagunak, jaitsi trenetik, mesedez.",
    ld_imminent_departure: "{destination} helmuga duen {service} {number} trena berehala irtengo da {platform} bidetik. Lagunak, jaitsi trenetik, mesedez.",
  },
  gl: {
    departures: "{service} {number} con destino a {destination} sairá pola vía {platform}, sector {sector}.",
    arrivals: "{service} {number} procedente de {origin} chegará pola vía {platform}, sector {sector}.",
    delay: "{service} {number} con destino a {destination} circula cun atraso aproximado de {delay} minutos. Desculpen as molestias.",
    cancelled: "{service} {number} con destino a {destination} foi cancelado. Desculpen as molestias.",
    platform_change: "Cambio de vía. {service} {number} con destino a {destination} sairá pola vía {platform}.",
    approaching: "Próxima chegada: {service} {number} con destino a {destination}, pola vía {platform}, sector {sector}.",
    arriving: "{service} {number} procedente de {origin} está entrando pola vía {platform}, sector {sector}.",
    at_platform: "{service} {number} con destino a {destination} atópase na vía {platform}.",
    standing_by: "Estacionado na vía {platform}, sector {sector}, {service} {number} con destino a {destination}.",
    ready_for_boarding: "{service} {number} con destino a {destination}, vía {platform}, sector {sector}. Pregámoslles aos viaxeiros que se preparen para embarcar.",
    boarding: "{service} {number} con destino a {destination}, vía {platform}, sector {sector}. Estase a realizar o embarque.",
    ready_to_depart: "{service} {number} con destino a {destination}, estacionado na vía {platform}, está a piques de saír.",
    imminent_departure: "{service} {number} con destino a {destination} vai saír inmediatamente.",
    departing: "{service} {number} con destino a {destination} está a saír da vía {platform}.",
    departed: "{service} {number} con destino a {destination} saíu da vía {platform}.",
    terminates_here: "{service} {number} procedente de {origin} remata aquí o seu percorrido. Pregámoslles aos viaxeiros que baixen do tren.",
    ld_departure: "{service} {number} con destino a {destination}, con saída ás {time}, sairá pola vía {platform}, sector {sector}. Este tren para en {stops}.",
    ld_boarding: "{service} {number} con destino a {destination}, con saída ás {time}. Estase a realizar o embarque pola vía {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number} con destino a {destination}, con saída ás {time}, estacionado na vía {platform}, vai saír. Pregámoslles aos acompañantes que baixen do tren.",
    ld_imminent_departure: "{service} {number} con destino a {destination} vai saír inmediatamente pola vía {platform}. Pregámoslles aos acompañantes que baixen do tren.",
  },
};

/** Plantillas por defecto anteriores ({type_name} sin operador): si una guardada coincide, se usa la nueva. */
const LEGACY_DEFAULT_TEMPLATES: Record<string, Partial<AnnouncementTemplates>> = {
  es: {
    departures: "Atención. Tren {type_name} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.",
    arrivals: "Atención. Tren {type_name} {number} procedente de {origin}, efectuará su llegada por la vía {platform}, sector {sector}.",
  },
  ca: {
    departures: "Atenció. Tren {type_name} {number} amb destinació a {destination}, efectuarà la seva sortida per la via {platform}, sector {sector}.",
    arrivals: "Atenció. Tren {type_name} {number} procedent de {origin}, efectuarà la seva arribada per la via {platform}, sector {sector}.",
  },
  en: {
    departures: "Attention. Train {type_name} {number} to {destination}, will depart from platform {platform}, sector {sector}.",
    arrivals: "Attention. Train {type_name} {number} from {origin}, will arrive at platform {platform}, sector {sector}.",
  },
  fr: {
    departures: "Attention. Le train {type_name} {number} à destination de {destination} partira voie {platform}, secteur {sector}.",
    arrivals: "Attention. Le train {type_name} {number} en provenance de {origin} arrivera voie {platform}, secteur {sector}.",
  },
  eu: {
    departures: "Adi. {destination} helmuga duen {type_name} {number} trena {platform} bidetik irtengo da, {sector} sektorean.",
    arrivals: "Adi. {origin}tik datorren {type_name} {number} trena {platform} bidetik iritsiko da, {sector} sektorean.",
  },
  gl: {
    departures: "Atención. O tren {type_name} {number} con destino a {destination} sairá pola vía {platform}, sector {sector}.",
    arrivals: "Atención. O tren {type_name} {number} procedente de {origin} chegará pola vía {platform}, sector {sector}.",
  },
};

const DEFAULT_PRESETS: AnnouncePreset[] = [
  { id: "welcome", label: "Bienvenida", text: "Bienvenidos a la estación. Mantengan su billete a mano y no crucen las vías." },
  { id: "closing", label: "Cierre", text: "Atención. La estación va a cerrar. Asegúrense de recoger todas sus pertenencias." },
  { id: "workshop", label: "Taller", text: "Atención. El taller de iniciación a la soldadura comenzará en 5 minutos en la sala contigua." },
  { id: "delay-warning", label: "Retraso general", text: "Rogamos disculpen las molestias. Debido a la densidad de tráfico ferroviario, algunos trenes pueden sufrir retrasos." },
  { id: "photo", label: "Foto", text: "Atención. Dentro de 10 minutos realizaremos la foto de grupo. Les rogamos se acerquen al área central." },
];

const SUPPORTED_LANGUAGES = new Set(["es", "ca", "en", "fr", "eu", "gl"]);

function normalizeLanguageCode(value?: string | null) {
  const lang = String(value || "").toLowerCase().trim();
  return SUPPORTED_LANGUAGES.has(lang) ? lang : "es";
}

export function resolveDisplayLanguage(config: Configish | null, preferredLanguage?: string) {
  const rawList = Array.isArray(config?.languages)
    ? config?.languages
    : typeof config?.languages === "string" && config.languages.trim().startsWith("[")
      ? (() => {
          try {
            const parsed = JSON.parse(config.languages);
            return Array.isArray(parsed) ? parsed : [config.languages];
          } catch {
            return [config.languages];
          }
        })()
      : typeof config?.languages === "string" && config.languages.includes(",")
        ? config.languages.split(",")
        : config?.languages != null
          ? [config.languages]
          : [];

  const normalized = rawList
    .map((value) => normalizeLanguageCode(String(value)))
    .filter((value, index, arr) => arr.indexOf(value) === index);

  const primary = normalizeLanguageCode(preferredLanguage || config?.language || normalized[0] || "es");
  return normalized.includes(primary) ? primary : (normalized[0] || primary);
}

export function defaultPresets(): AnnouncePreset[] {
  return DEFAULT_PRESETS;
}

function safeParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function defaultTemplate(mode: string, language = "es"): string {
  const templates = DEFAULT_TEMPLATES[language] || DEFAULT_TEMPLATES.es;
  return (templates as Record<string, string>)[mode] || (mode === "arrivals" ? templates.arrivals : templates.departures);
}

/** Minutos de retraso (estimada − programada, "HH:MM"); "" si no hay. */
export function delayMinutes(train: Trainish): string {
  const toMin = (t?: string | null) => {
    const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const s = toMin(train.scheduled_time);
  const e = toMin(train.expected_time);
  if (s == null || e == null) return "";
  let d = e - s;
  if (d < -720) d += 1440;
  return d > 0 ? String(d) : "";
}

/** "AVE de Renfe" (o "Renfe AVE" en inglés); sin operador, solo el tipo. */
export function serviceLabel(train: Trainish, language = "es"): string {
  const name = String(train.type_name || train.type_code || "").trim();
  const op = String(train.operator_name || "").trim();
  if (!op) return name;
  if (!name) return op;
  if (name.toLowerCase().includes(op.toLowerCase())) return name; // "OUIGO" de Ouigo
  if (language === "en") return `${op} ${name}`;
  if (language === "eu") return `${op}-ren ${name}`;
  return `${name} de ${op}`;
}

/** Número sin el tipo delante ("AVE 123" → "123"), para no decir "AVE AVE". */
const bareNumber = (train: Trainish) => {
  const num = String(train.number || "").trim();
  for (const prefix of [train.type_name, train.type_code]) {
    const p = String(prefix || "").trim();
    if (p && num.toLowerCase().startsWith(`${p.toLowerCase()} `)) return num.slice(p.length).trim();
  }
  return num;
};

export function renderTemplate(template: string, train: Trainish, language = "es"): string {
  const vars: Record<string, string> = {
    number: bareNumber(train),
    service: serviceLabel(train, language),
    delay: delayMinutes(train),
    time: String(train.scheduled_time || "").slice(0, 5),
    type_name: train.type_name || "",
    type_code: train.type_code || "",
    operator: train.operator_name || "",
    origin: train.origin || "",
    destination: train.destination || "",
    platform: train.platform && train.platform !== "-" ? train.platform : "sin vía asignada",
    sector: train.sector && train.sector !== "-" ? train.sector : "sin sector",
    status: train.status || "",
    stops: train.stops?.join(", ") || "",
  };
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] || "");
}

export function loadVoiceSettings(config: Configish | null): VoiceSettings {
  return {
    rate: config?.tts_rate ? parseFloat(config.tts_rate) : 0.95,
    pitch: config?.tts_pitch ? parseFloat(config.tts_pitch) : 1,
    volume: config?.tts_volume ? parseFloat(config.tts_volume) : 1,
    voiceURI: config?.tts_voice || "",
  };
}

export function getVoiceURIForLanguage(config: Configish | null, language?: string) {
  const lang = resolveDisplayLanguage(config, language);
  const voiceMap = safeParse<Record<string, string>>(config?.tts_voice_map, {});
  const configured = voiceMap[lang] || config?.tts_voice || "";
  if (configured) return configured;
  const bcp47 = LANG_TO_BCP47[lang];
  if (bcp47) {
    // Sin voz configurada: una local del idioma (funciona sin conexión) si la hay.
    // Incluye las voces sin conexión del servidor (Piper) por si el navegador no tiene ninguna.
    const match = pickVoiceForLanguage(getVoices(), bcp47.split("-")[0]);
    if (match) return match.voiceURI;
  }
  return "";
}

export function getAnnouncementTemplate(config: Configish | null, mode: AnnouncementType | string, language?: string) {
  const lang = resolveDisplayLanguage(config, language);
  const templateMap = safeParse<Record<string, AnnouncementTemplates>>(config?.announce_templates_map, {});
  const byLang = templateMap[lang];
  if (byLang && typeof byLang === "object") {
    const saved = (byLang as Record<string, string | undefined>)[mode];
    const legacyText = (LEGACY_DEFAULT_TEMPLATES[lang] as Record<string, string | undefined> | undefined)?.[mode] ?? null;
    // Copias guardadas de plantillas por defecto anteriores ({type_name} o {service} con "Atención. Tren") → la actual.
    const isOldDefault = legacyText != null && (saved === legacyText || saved === legacyText.replace("{type_name}", "{service}"));
    return saved && !isOldDefault ? saved : defaultTemplate(mode, lang);
  }
  if (mode !== "departures" && mode !== "arrivals") return defaultTemplate(mode, lang);
  const legacy = mode === "arrivals" ? config?.announce_arrival : config?.announce_departure;
  return legacy || defaultTemplate(mode, lang);
}

/** Locución en curso: avisa al terminar (voz del navegador o audio de Piper). */
export type SpeechHandle = { onend?: () => void; onerror?: () => void };
let currentAudio: HTMLAudioElement | null = null;

/** Corta la locución en curso y vacía la cola. */
export function stopSpeaking() {
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}

export function speak(text: string, settings?: VoiceSettings, langCode?: string): SpeechHandle {
  const handle: SpeechHandle = {};
  if (isOfflineVoiceURI(settings?.voiceURI)) {
    // Voz sin conexión: el backend genera el audio con Piper.
    const audio = new Audio(offlineSpeakUrl(offlineVoiceId(settings!.voiceURI!), text));
    audio.volume = settings?.volume ?? 1;
    audio.playbackRate = settings?.rate ?? 1;
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      handle.onend?.();
    };
    audio.onerror = () => handle.onerror?.();
    audio.play().catch(() => handle.onerror?.());
    return handle;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.onend = () => handle.onend?.();
  u.onerror = () => handle.onerror?.();
  if (settings?.voiceURI) {
    const voices = window.speechSynthesis.getVoices();
    const found = voices.find((v) => v.voiceURI === settings.voiceURI);
    if (found) u.voice = found;
  }
  u.lang = LANG_TO_BCP47[langCode || ""] || "es-ES";
  u.rate = settings?.rate ?? 0.95;
  u.pitch = settings?.pitch ?? 1;
  u.volume = settings?.volume ?? 1;
  window.speechSynthesis.speak(u);
  return handle;
}

export function speakWithConfig(text: string, config: Configish | null) {
  const vs = loadVoiceSettings(config);
  speak(text, vs, resolveDisplayLanguage(config));
}

function resolvePreAnnounce(train: Trainish): string | null {
  return train.type_pre_announce
    || train.operator_pre_announce
    || train.station_pre_announce
    || null;
}

/**
 * Locución de un tren. `language` fuerza el idioma (si no, el principal del
 * display). La promesa se resuelve al terminar (o fallar), para encadenar idiomas.
 */
export function announceTrain(train: Trainish, config: Configish | null, template?: string, language?: string, type?: AnnouncementType): Promise<void> {
  const lang = resolveDisplayLanguage(config, language);
  const mode = type || (config?.mode === "arrivals" ? "arrivals" : "departures");
  const resolvedTemplate = template || getAnnouncementTemplate(config, mode, lang);
  const text = renderTemplate(resolvedTemplate, train, lang);
  const vs = {
    ...loadVoiceSettings(config),
    voiceURI: getVoiceURIForLanguage(config, lang),
  };
  const pre = resolvePreAnnounce(train);
  return new Promise<void>((resolve) => {
    const doSpeak = () => {
      const h = speak(text, vs, lang);
      h.onend = () => resolve();
      h.onerror = () => resolve();
    };
    if (pre) {
      const audio = new Audio(pre.startsWith("http") ? pre : `${API_URL}${pre}`);
      audio.onended = doSpeak;
      audio.play().catch(doSpeak);
    } else {
      doSpeak();
    }
  });
}

/** Voces del navegador y, detrás, las sin conexión del servidor (Piper). */
export function getVoices(): SpeechSynthesisVoice[] {
  return [...window.speechSynthesis.getVoices(), ...offlineVoices().map(toVoiceLike)];
}

export function parsePresets(raw: string | null | undefined): AnnouncePreset[] {
  if (!raw) return DEFAULT_PRESETS;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return DEFAULT_PRESETS;
  } catch {
    return DEFAULT_PRESETS;
  }
}
