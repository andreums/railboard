import { API_URL } from "./api";
import { pickVoiceForLanguage } from "./voices";
import { isOfflineVoiceURI, offlineSpeakUrl, offlineVoiceId, offlineVoices, toVoiceLike } from "./offlineVoices";
import { spokenNumbers } from "./spokenNumbers";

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
  /** «Procedente de X y Y»: si está, la megafonía lo dice en lugar del origen. */
  from_places?: string | null;
  short_train?: boolean | number | null;
  accessible?: boolean | number | null;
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
  va: "ca-ES",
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
  station_name?: string | null;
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
  jingles?: Partial<Record<JingleSlot, string>>;
};

/** Tipos de anuncio de un tren: cada idioma tiene una plantilla para cada uno. */
export const ANNOUNCEMENT_TYPES = ["departures", "pre_departure", "arrivals", "approaching", "arriving", "at_platform", "standing_by", "ready_for_boarding", "boarding", "ready_to_depart", "imminent_departure", "departing", "departed", "delay", "cancelled", "platform_change", "terminates_here", "ld_departure", "ld_boarding", "ld_ready_to_depart", "ld_imminent_departure", "non_stop", "last_call", "connections"] as const;
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number];
/** Grupos para mostrar los tipos en el admin (el primero, abierto). */
export const ANNOUNCEMENT_GROUPS: { label: string; types: AnnouncementType[] }[] = [
  { label: "Habituales", types: ["departures", "pre_departure", "arrivals", "delay", "cancelled", "platform_change"] },
  { label: "En andén", types: ["approaching", "arriving", "at_platform", "standing_by", "ready_for_boarding", "boarding", "ready_to_depart", "imminent_departure", "departing", "departed", "terminates_here"] },
  { label: "Larga distancia", types: ["ld_departure", "ld_boarding", "ld_ready_to_depart", "ld_imminent_departure"] },
  { label: "A mano", types: ["non_stop", "last_call", "connections"] },
];
export const ANNOUNCEMENT_TYPE_LABELS: Record<AnnouncementType, string> = {
  departures: "Salida",
  pre_departure: "Salida próxima (5 min antes, con paradas)",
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
  ready_to_depart: "A punto de salir (1 min antes)",
  imminent_departure: "Salida inmediata",
  departing: "Saliendo",
  departed: "Ha salido",
  terminates_here: "Final de recorrido",
  ld_departure: "Larga distancia · salida",
  ld_boarding: "Larga distancia · embarque",
  ld_ready_to_depart: "Larga distancia · a punto de salir",
  ld_imminent_departure: "Larga distancia · salida inmediata",
  non_stop: "Tren sin parada",
  last_call: "Último aviso",
  connections: "Correspondencias",
};
export type AnnouncementTemplates = Record<AnnouncementType, string>;

const DEFAULT_TEMPLATES: Record<string, AnnouncementTemplates> = {
  es: {
    departures: "{service}, destino {destination}, con salida a las {time}, vía {platform}, sector {sector}.",
    pre_departure: "{service}, procedente de {origin}, destino {destination}, vía {platform}, {stops_phrase}.",
    arrivals: "{service}, procedente de {origin}, efectuará su entrada por vía {platform}, sector {sector}.",
    delay: "Atención: tren {service}, procedente de {origin}, destino {destination}, circula con una demora aproximada de {delay} minutos. Rogamos disculpen las molestias.",
    cancelled: "{service} {number}, destino {destination}, con salida a las {time}, queda sin servicio en esta estación. Disculpen las molestias.",
    platform_change: "Cambio de vía. {service}, destino {destination}, con salida a las {time} por vía {platform}, sector {sector}.",
    approaching: "{service}, destino {destination}, efectuará su entrada por vía {platform}, sector {sector}. Por su seguridad, manténganse alejados del borde del andén.",
    arriving: "{service}, procedente de {origin}, está efectuando su entrada por vía {platform}, sector {sector}. Por su seguridad, manténganse alejados del borde del andén.",
    at_platform: "{service}, procedente de {origin}, vía {platform}, sector {sector}.",
    standing_by: "{service}, destino {destination}, con salida a las {time}, estacionado en vía {platform}, sector {sector}.",
    ready_for_boarding: "{service}, destino {destination}, con salida a las {time}, vía {platform}, sector {sector}. Pueden acceder al andén.",
    boarding: "{service}, destino {destination}, con salida a las {time}, está efectuando el embarque por vía {platform}, sector {sector}.",
    ready_to_depart: "Estacionado en vía {platform}, {service_name} destino {destination}, está a punto de salir.",
    imminent_departure: "{service}, destino {destination}, {stops_phrase}, vía {platform}, sector {sector}, salida inmediata. Por favor, no intenten acceder al tren.",
    departing: "{service}, destino {destination}, está efectuando su salida por vía {platform}. Por su seguridad, manténganse alejados del borde del andén.",
    departed: "{service}, destino {destination}, ha efectuado su salida.",
    terminates_here: "{service}, procedente de {origin}, estacionado en vía {platform}, finaliza aquí su recorrido. Rogamos a los viajeros que abandonen el tren.",
    ld_departure: "{service}, destino {destination}, con salida a las {time}, vía {platform}, sector {sector}. Este tren efectúa parada en {stops}.",
    ld_boarding: "{service}, destino {destination}, con salida a las {time}, está efectuando el embarque por vía {platform}, sector {sector}. Les rogamos tengan preparados su billete y su documentación.",
    ld_ready_to_depart: "{service}, destino {destination}, {stops_phrase}, vía {platform}, sector {sector}, va a efectuar su salida. Se ruega a los acompañantes de los viajeros que no suban al tren.",
    ld_imminent_departure: "{service}, destino {destination}, {stops_phrase}, vía {platform}, sector {sector}, salida inmediata. Se ruega a los acompañantes de los viajeros que no suban al tren.",
    non_stop: "{service}, sin parada en esta estación, va a pasar por vía {platform}. Por su seguridad, manténganse alejados del borde del andén.",
    last_call: "Último aviso. {service}, destino {destination}, vía {platform}, va a efectuar su salida.",
    connections: "{service}, destino {destination}, vía {platform}. Correspondencias: {?correspondencias}.",
  },
  ca: {
    departures: "{service}, destinació {destination}, amb sortida a les {time}, via {platform}, sector {sector}.",
    pre_departure: "{service}, procedent de {origin}, destinació {destination}, via {platform}, {stops_phrase}.",
    arrivals: "{service}, procedent de {origin}, efectuarà la seva entrada per la via {platform}, sector {sector}.",
    delay: "Atenció: tren {service}, procedent de {origin}, destinació {destination}, circula amb un retard aproximat de {delay} minuts. Preguem que disculpin les molèsties.",
    cancelled: "{service} {number}, destinació {destination}, amb sortida a les {time}, queda sense servei en aquesta estació. Disculpin les molèsties.",
    platform_change: "Canvi de via. {service}, destinació {destination}, amb sortida a les {time} per la via {platform}, sector {sector}.",
    approaching: "{service}, destinació {destination}, efectuarà la seva entrada per la via {platform}, sector {sector}. Per la seva seguretat, mantinguin-se allunyats de la vora de l'andana.",
    arriving: "{service}, procedent de {origin}, està efectuant la seva entrada per la via {platform}, sector {sector}. Per la seva seguretat, mantinguin-se allunyats de la vora de l'andana.",
    at_platform: "{service}, procedent de {origin}, via {platform}, sector {sector}.",
    standing_by: "{service}, destinació {destination}, amb sortida a les {time}, estacionat a la via {platform}, sector {sector}.",
    ready_for_boarding: "{service}, destinació {destination}, amb sortida a les {time}, via {platform}, sector {sector}. Poden accedir a l'andana.",
    boarding: "{service}, destinació {destination}, amb sortida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}.",
    ready_to_depart: "Estacionat en via {platform}, {service_name} destinació {destination}, és a punt de sortir.",
    imminent_departure: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, sortida immediata. Si us plau, no intentin pujar al tren.",
    departing: "{service}, destinació {destination}, està efectuant la seva sortida per la via {platform}. Per la seva seguretat, mantinguin-se allunyats de la vora de l'andana.",
    departed: "{service}, destinació {destination}, ha efectuat la seva sortida.",
    terminates_here: "{service}, procedent de {origin}, estacionat a la via {platform}, finalitza aquí el seu recorregut. Preguem als viatgers que baixin del tren.",
    ld_departure: "{service}, destinació {destination}, amb sortida a les {time}, via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    ld_boarding: "{service}, destinació {destination}, amb sortida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}. Preguem que tinguin preparats el bitllet i la documentació.",
    ld_ready_to_depart: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, efectuarà la seva sortida. Es prega als acompanyants dels viatgers que no pugin al tren.",
    ld_imminent_departure: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, sortida immediata. Es prega als acompanyants dels viatgers que no pugin al tren.",
    non_stop: "{service}, sense parada en aquesta estació, passarà per la via {platform}. Per la seva seguretat, mantinguin-se allunyats de la vora de l'andana.",
    last_call: "Últim avís. {service}, destinació {destination}, via {platform}, efectuarà la seva sortida.",
    connections: "{service}, destinació {destination}, via {platform}. Correspondències: {?correspondències}.",
  },
  va: {
    departures: "{service}, destinació {destination}, amb eixida a les {time}, via {platform}, sector {sector}.",
    pre_departure: "{service}, procedent de {origin}, destinació {destination}, via {platform}, {stops_phrase}.",
    arrivals: "{service}, procedent de {origin}, efectuarà l'entrada per la via {platform}, sector {sector}.",
    delay: "Atenció: tren {service}, procedent de {origin}, destinació {destination}, circula amb un retard aproximat de {delay} minuts. Preguem que disculpen les molèsties.",
    cancelled: "{service} {number}, destinació {destination}, amb eixida a les {time}, queda sense servei en aquesta estació. Disculpen les molèsties.",
    platform_change: "Canvi de via. {service}, destinació {destination}, amb eixida a les {time} per la via {platform}, sector {sector}.",
    approaching: "{service}, destinació {destination}, efectuarà l'entrada per la via {platform}, sector {sector}. Per la seva seguretat, mantinguen-se allunyats de la vora de l'andana.",
    arriving: "{service}, procedent de {origin}, està efectuant l'entrada per la via {platform}, sector {sector}. Per la seva seguretat, mantinguen-se allunyats de la vora de l'andana.",
    at_platform: "{service}, procedent de {origin}, via {platform}, sector {sector}.",
    standing_by: "{service}, destinació {destination}, amb eixida a les {time}, estacionat a la via {platform}, sector {sector}.",
    ready_for_boarding: "{service}, destinació {destination}, amb eixida a les {time}, via {platform}, sector {sector}. Poden accedir a l'andana.",
    boarding: "{service}, destinació {destination}, amb eixida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}.",
    ready_to_depart: "Estacionat en via {platform}, {service_name} destinació {destination}, està a punt d'eixir.",
    imminent_departure: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, eixida immediata. Si us plau, no intenten pujar al tren.",
    departing: "{service}, destinació {destination}, està efectuant l'eixida per la via {platform}. Per la seva seguretat, mantinguen-se allunyats de la vora de l'andana.",
    departed: "{service}, destinació {destination}, ha efectuat l'eixida.",
    terminates_here: "{service}, procedent de {origin}, estacionat a la via {platform}, finalitza aquí el seu recorregut. Preguem als viatgers que baixen del tren.",
    ld_departure: "{service}, destinació {destination}, amb eixida a les {time}, via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    ld_boarding: "{service}, destinació {destination}, amb eixida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}. Preguem que tinguen preparats el bitllet i la documentació.",
    ld_ready_to_depart: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, efectuarà l'eixida. Es prega als acompanyants dels viatgers que no pugen al tren.",
    ld_imminent_departure: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, eixida immediata. Es prega als acompanyants dels viatgers que no pugen al tren.",
    non_stop: "{service}, sense parada en esta estació, passarà per la via {platform}. Per la seua seguretat, mantinguen-se allunyats de la vora de l'andana.",
    last_call: "Últim avís. {service}, destinació {destination}, via {platform}, efectuarà la seua eixida.",
    connections: "{service}, destinació {destination}, via {platform}. Correspondències: {?correspondències}.",
  },
  en: {
    departures: "{service} {number}, to {destination} will depart from platform {platform}, sector {sector}.",
    pre_departure: "{service}, from {origin}, to {destination}, platform {platform}, {stops_phrase}.",
    arrivals: "{service} {number}, from {origin} will arrive at platform {platform}, sector {sector}.",
    delay: "Attention please: {service} train, from {origin}, to {destination}, is running approximately {delay} minutes late. We apologise for the inconvenience.",
    cancelled: "{service} {number}, to {destination} has been cancelled. We apologise for the inconvenience.",
    platform_change: "Platform change. {service} {number}, to {destination} will depart from platform {platform}, sector {sector}.",
    approaching: "The next train to arrive is {service} {number}, to {destination}, at platform {platform}, sector {sector}.",
    arriving: "{service} {number}, from {origin} is now arriving at platform {platform}, sector {sector}.",
    at_platform: "{service} {number}, to {destination} is at platform {platform}.",
    standing_by: "Standing at platform {platform}, sector {sector}: {service} {number}, to {destination}.",
    ready_for_boarding: "{service} {number}, to {destination}, platform {platform}, sector {sector}. Passengers, please get ready to board.",
    boarding: "{service} {number}, to {destination}, platform {platform}, sector {sector}, is now boarding.",
    ready_to_depart: "Standing at platform {platform}, {service_name} to {destination}. It is about to depart.",
    imminent_departure: "{service} {number}, to {destination} is departing immediately.",
    departing: "{service} {number}, to {destination} is now departing from platform {platform}.",
    departed: "{service} {number}, to {destination} has departed from platform {platform}.",
    terminates_here: "{service} {number}, from {origin} terminates here. All passengers please leave the train.",
    ld_departure: "{service} {number}, to {destination}, departing at {time}, will leave from platform {platform}, sector {sector}. This train calls at {stops}.",
    ld_boarding: "{service} {number}, to {destination}, departing at {time}, is now boarding at platform {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number}, to {destination}, departing at {time} from platform {platform}, is ready to depart. Visitors, please leave the train.",
    ld_imminent_departure: "{service} {number}, to {destination} is departing immediately from platform {platform}. Visitors, please leave the train.",
    non_stop: "{service} is passing through platform {platform} without stopping. For your safety, stand clear of the platform edge.",
    last_call: "Last call. {service} to {destination} is about to depart from platform {platform}.",
    connections: "{service} to {destination}, platform {platform}. Connections: {?connections}.",
  },
  fr: {
    departures: "{service} {number}, à destination de {destination} partira voie {platform}, secteur {sector}.",
    pre_departure: "{service} {number}, à destination de {destination}, avec arrêts à {stops}, partira voie {platform}, secteur {sector}.",
    arrivals: "{service} {number}, en provenance de {origin} arrivera voie {platform}, secteur {sector}.",
    delay: "{service} {number}, à destination de {destination} circule avec un retard d'environ {delay} minutes. Nous vous prions de nous excuser.",
    cancelled: "{service} {number}, à destination de {destination} est supprimé. Nous vous prions de nous excuser.",
    platform_change: "Changement de voie. {service} {number}, à destination de {destination} partira voie {platform}, secteur {sector}.",
    approaching: "Prochaine arrivée : {service} {number}, à destination de {destination}, voie {platform}, secteur {sector}.",
    arriving: "{service} {number}, en provenance de {origin} entre en gare voie {platform}, secteur {sector}.",
    at_platform: "{service} {number}, à destination de {destination} est à quai voie {platform}.",
    standing_by: "Stationné voie {platform}, secteur {sector} : {service} {number}, à destination de {destination}.",
    ready_for_boarding: "{service} {number}, à destination de {destination}, voie {platform}, secteur {sector}. Les voyageurs sont priés de se préparer à monter.",
    boarding: "{service} {number}, à destination de {destination}, voie {platform}, secteur {sector}. L'embarquement est en cours.",
    ready_to_depart: "Stationné voie {platform}, {service_name} à destination de {destination}, va bientôt partir.",
    imminent_departure: "{service} {number}, à destination de {destination} va partir immédiatement.",
    departing: "{service} {number}, à destination de {destination} quitte la voie {platform}.",
    departed: "{service} {number}, à destination de {destination} est parti de la voie {platform}.",
    terminates_here: "{service} {number}, en provenance de {origin} termine ici son parcours. Tous les voyageurs sont priés de descendre.",
    ld_departure: "{service} {number}, à destination de {destination}, départ à {time}, partira voie {platform}, secteur {sector}. Ce train dessert {stops}.",
    ld_boarding: "{service} {number}, à destination de {destination}, départ à {time}. L'embarquement est en cours voie {platform}, secteur {sector}.",
    ld_ready_to_depart: "{service} {number}, à destination de {destination}, départ à {time}, voie {platform}, va partir. Les accompagnateurs sont priés de descendre du train.",
    ld_imminent_departure: "{service} {number}, à destination de {destination} va partir immédiatement de la voie {platform}. Les accompagnateurs sont priés de descendre du train.",
    non_stop: "{service}, sans arrêt dans cette gare, va passer voie {platform}. Pour votre sécurité, éloignez-vous de la bordure du quai.",
    last_call: "Dernier appel. {service}, à destination de {destination}, voie {platform}, va partir.",
    connections: "{service}, à destination de {destination}, voie {platform}. Correspondances : {?correspondances}.",
  },
  eu: {
    departures: "{destination} helmuga duen {service} {number} trena {platform} bidetik irtengo da, {sector} sektorean.",
    pre_departure: "{service} trena, {origin}tik datorrena, {destination} helmuga duena, {platform} bidea. Tren hau {stops} geltokietan geldituko da.",
    arrivals: "{origin}tik datorren {service} {number} trena {platform} bidetik iritsiko da, {sector} sektorean.",
    delay: "Adi: {service} trena, {origin}tik datorrena, {destination} helmuga duena, {delay} minutu inguruko atzerapenarekin dabil. Barkatu eragozpenak.",
    cancelled: "{destination} helmuga duen {service} {number} trena bertan behera geratu da. Barkatu eragozpenak.",
    platform_change: "Bide aldaketa. {destination} helmuga duen {service} {number} trena {platform} bidetik irtengo da, {sector} sektorean.",
    approaching: "Hurrengo iritsiera: {destination} helmuga duen {service} {number} trena, {platform} bidetik, {sector} sektorean.",
    arriving: "{origin}tik datorren {service} {number} trena {platform} bidetik sartzen ari da, {sector} sektorean.",
    at_platform: "{destination} helmuga duen {service} {number} trena {platform} bidean dago.",
    standing_by: "{platform} bidean, {sector} sektorean: {destination} helmuga duen {service} {number} trena.",
    ready_for_boarding: "{destination} helmuga duen {service} {number} trena, {platform} bidea, {sector} sektorea. Bidaiariak, prestatu trenera igotzeko.",
    boarding: "{destination} helmuga duen {service} {number} trena, {platform} bidea, {sector} sektorea. Trenera igotzen ari dira.",
    ready_to_depart: "{platform} bidean geldirik, {destination} helmuga duen {service_name} trena irteteko zorian dago.",
    imminent_departure: "{destination} helmuga duen {service} {number} trena berehala irtengo da.",
    departing: "{destination} helmuga duen {service} {number} trena {platform} bidetik irteten ari da.",
    departed: "{destination} helmuga duen {service} {number} trena {platform} bidetik irten da.",
    terminates_here: "{origin}tik datorren {service} {number} trenak hemen amaitzen du ibilbidea. Bidaiariak, jaitsi trenetik, mesedez.",
    ld_departure: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena, {platform} bidetik irtengo da, {sector} sektorean. Tren hau {stops} geltokietan geldituko da.",
    ld_boarding: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena. Trenera igotzen ari dira {platform} bidetik, {sector} sektorean.",
    ld_ready_to_depart: "{destination} helmuga duen {service} {number} trena, {time}etan irtengo dena, {platform} bidetik irtetear dago. Lagunak, jaitsi trenetik, mesedez.",
    ld_imminent_departure: "{destination} helmuga duen {service} {number} trena berehala irtengo da {platform} bidetik. Lagunak, jaitsi trenetik, mesedez.",
    non_stop: "{service} trena geldialdirik gabe pasatuko da {platform} bidetik. Zure segurtasunerako, urrundu nasaren ertzetik.",
    last_call: "Azken deia. {destination} helmuga duen {service} trena {platform} bidetik irtetear dago.",
    connections: "{destination} helmuga duen {service} trena, {platform} bidea. Loturak: {?loturak}.",
  },
  gl: {
    departures: "{service} {number}, con destino a {destination} sairá pola vía {platform}, sector {sector}.",
    pre_departure: "{service}, procedente de {origin}, con destino a {destination}, vía {platform}, {stops_phrase}.",
    arrivals: "{service} {number}, procedente de {origin} chegará pola vía {platform}, sector {sector}.",
    delay: "Atención: tren {service}, procedente de {origin}, con destino a {destination}, circula cun atraso aproximado de {delay} minutos. Rogamos desculpen as molestias.",
    cancelled: "{service} {number}, con destino a {destination} foi cancelado. Desculpen as molestias.",
    platform_change: "Cambio de vía. {service} {number}, con destino a {destination} sairá pola vía {platform}, sector {sector}.",
    approaching: "Próxima chegada: {service} {number}, con destino a {destination}, pola vía {platform}, sector {sector}.",
    arriving: "{service} {number}, procedente de {origin} está entrando pola vía {platform}, sector {sector}.",
    at_platform: "{service} {number}, con destino a {destination} atópase na vía {platform}.",
    standing_by: "Estacionado na vía {platform}, sector {sector}, {service} {number}, con destino a {destination}.",
    ready_for_boarding: "{service} {number}, con destino a {destination}, vía {platform}, sector {sector}. Pregámoslles aos viaxeiros que se preparen para embarcar.",
    boarding: "{service} {number}, con destino a {destination}, vía {platform}, sector {sector}. Estase a realizar o embarque.",
    ready_to_depart: "Estacionado na vía {platform}, {service_name} con destino a {destination}, está a piques de saír.",
    imminent_departure: "{service} {number}, con destino a {destination} vai saír inmediatamente.",
    departing: "{service} {number}, con destino a {destination} está a saír da vía {platform}.",
    departed: "{service} {number}, con destino a {destination} saíu da vía {platform}.",
    terminates_here: "{service} {number}, procedente de {origin} remata aquí o seu percorrido. Pregámoslles aos viaxeiros que baixen do tren.",
    ld_departure: "{service} {number}, con destino a {destination}, con saída ás {time}, sairá pola vía {platform}, sector {sector}. Este tren para en {stops}.",
    ld_boarding: "{service} {number}, con destino a {destination}, con saída ás {time}. Estase a realizar o embarque pola vía {platform}, sector {sector}.",
    ld_ready_to_depart: "{service} {number}, con destino a {destination}, con saída ás {time}, estacionado na vía {platform}, vai saír. Pregámoslles aos acompañantes que baixen do tren.",
    ld_imminent_departure: "{service} {number}, con destino a {destination} vai saír inmediatamente pola vía {platform}. Pregámoslles aos acompañantes que baixen do tren.",
    non_stop: "{service}, sen parada nesta estación, vai pasar pola vía {platform}. Pola súa seguridade, manténganse afastados do bordo da plataforma.",
    last_call: "Último aviso. {service}, con destino a {destination}, vía {platform}, vai saír.",
    connections: "{service}, con destino a {destination}, vía {platform}. Correspondencias: {?correspondencias}.",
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

const SUPPORTED_LANGUAGES = new Set(["es", "ca", "va", "en", "fr", "eu", "gl"]);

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

/**
 * Hora para decirla en voz alta: "19:45" → "19 horas y 45 minutos" (es),
 * "19 hores i 45 minuts" (ca/va)… Sin minutos, solo la hora ("19 horas").
 */
export function spokenTime(value?: string | null, language = "es"): string {
  const m = String(value || "").match(/^(\d{1,2})[:.h](\d{2})/);
  if (!m) return String(value || "").trim();
  const h = Number(m[1]);
  const min = Number(m[2]);
  const one = (n: number, sing: string, plur: string) => `${n} ${n === 1 ? sing : plur}`;
  switch (language) {
    case "ca":
    case "va":
      return min ? `${one(h, "hora", "hores")} i ${one(min, "minut", "minuts")}` : one(h, "hora", "hores");
    case "gl":
      return min ? `${one(h, "hora", "horas")} e ${one(min, "minuto", "minutos")}` : one(h, "hora", "horas");
    case "fr":
      return min ? `${one(h, "heure", "heures")} ${min}` : one(h, "heure", "heures");
    case "en":
      return min ? `${h} ${String(min).padStart(2, "0")}` : `${h} hundred`;
    case "eu":
      return min ? `${h}:${String(min).padStart(2, "0")}` : `${h}:00`;
    default:
      return min ? `${one(h, "hora", "horas")} y ${one(min, "minuto", "minutos")}` : one(h, "hora", "horas");
  }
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

/** "Cercanías" en el idioma de la locución: Rodalies (ca), Aldirikoak (eu). */
const COMMUTER_WORD: Record<string, string> = { ca: "Rodalies", va: "Rodalia", eu: "Aldirikoak" };
export function localizeCommuter(name: string, language = "es"): string {
  const word = COMMUTER_WORD[language];
  return word ? name.replace(/^(Cercan[ií]as|Rodalies)\b/i, word) : name;
}

/** «Rodalies» o «Cercanías», según el tipo. */
export function commuterWord(train: Trainish): string {
  const name = String(train.type_name || "").trim();
  const code = String(train.type_code || "").trim().toUpperCase().replace(/^[A-Z]{2}-/, "");
  return /rodalies|rodalia/i.test(name) || /^R\d/.test(code) ? "Rodalies" : "Cercanías";
}

/** Solo la línea de un tren de Cercanías o Rodalies: «C-3», «C-4a», «R1», «R2 Nord». */
export function commuterLine(train: Trainish): string {
  return commuterName(train).replace(/^(Cercanías|Rodalies)\s*/, "");
}

/**
 * Cercanías y Rodalies sin el lugar: "Cercanías València C-3" → "Cercanías C-3",
 * "R1 Rodalies Barcelona" → "Rodalies R1", "R2 Nord" → "Rodalies R2 Nord".
 */
export function commuterName(train: Trainish): string {
  const name = String(train.type_name || "").trim();
  const code = String(train.type_code || "").trim().toUpperCase().replace(/^[A-Z]{2}-/, "");
  const isRodalies = /rodalies|rodalia/i.test(name) || /^R\d/.test(code);
  const word = isRodalies ? "Rodalies" : "Cercanías";
  if (isRodalies) {
    const nordSud = name.match(/\b(R\d+)\s+(Nord|Sud)\b/i);
    if (nordSud) return `${word} ${nordSud[1].toUpperCase()} ${nordSud[2]}`;
    const line = name.match(/\bR\d+[NS]?\b/i)?.[0] || code;
    return line ? `${word} ${line.toUpperCase()}` : word;
  }
  const line = name.match(/\bC-?\d+[a-z]?\b/i)?.[0] || code.match(/^C-?\d+[A-Z]?$/)?.[0] || "";
  const pretty = line ? line.replace(/^c-?/i, "C-").replace(/(\d)([A-Z])$/, (_, d, l) => d + l.toLowerCase()) : "";
  return pretty ? `${word} ${pretty}` : word;
}

/**
 * Línea de un tren de Rodalies de Catalunya o regional de Catalunya, como se dice en catalán:
 * «R4», «R2 Nord», «R15», «RG1», «RL4». null si no es de esa red.
 */
export function catalanLine(train: Trainish): string | null {
  const code = String(train.type_code || "").trim().toUpperCase().replace(/^[A-Z]{2}-/, "");
  if (!/^R(?:[1-8][NS]?|1[1-7])$|^R[GLT]\d+$/.test(code)) return null;
  const nordSud = String(train.type_name || "").match(/\b(R\d+)\s+(Nord|Sud)\b/i);
  if (nordSud) return `${nordSud[1].toUpperCase()} ${nordSud[2][0].toUpperCase()}${nordSud[2].slice(1).toLowerCase()}`;
  const split = code.match(/^(R2)([NS])$/);
  return split ? `${split[1]} ${split[2] === "N" ? "Nord" : "Sud"}` : code;
}

/** «Media Distancia» no se deja en castellano en los avisos en catalán o valenciano. */
const MEDIUM_DISTANCE: Record<string, string> = { ca: "Mitja Distància", va: "Mitjana Distància" };

/** Tipo y operador sin "de": "Euromed Renfe", "AVE Renfe"; sin operador, solo el tipo. */
export function serviceLabel(train: Trainish, language = "es", byLine = true): string {
  const rawName = String(train.type_name || train.type_code || "").trim();
  const regional = MEDIUM_DISTANCE[language];
  const name = regional ? rawName.replace(/media distancia/i, regional) : rawName;
  const op = String(train.operator_name || "").trim();
  // En catalán y castellano, Rodalies de Catalunya y los regionales de Catalunya se anuncian por su línea: «R4».
  const line = byLine && (language === "ca" || language === "es") ? catalanLine(train) : null;
  if (line) return line;
  // Cercanías y Rodalies: en megafonía solo «Cercanías» / «Rodalies», sin la línea.
  if (isCommuterTrain(train)) return localizeCommuter(commuterWord(train), language);
  if (!op) return name;
  if (!name) return op;
  if (name.toLowerCase().includes(op.toLowerCase())) return name; // "OUIGO" de Ouigo
  return `${name} ${op}`;
}

/** ¿Cercanías o Rodalies? (por el nombre o el código del tipo: "Cercanías València C-3", "R1 Rodalies…", "MA-C4A") */
export const isCommuterTrain = (train: Trainish) =>
  /cercan[ií]as|rodalies|rodalia/i.test(String(train.type_name || "")) ||
  /^([A-Z]{2}-)?C-?\d/i.test(String(train.type_code || "")) ||
  /^R[1-8][NS]?$/i.test(String(train.type_code || "").trim()); // R1…R8, R2 Nord/Sud

/** ¿Regional o Media Distancia? ("Regional Exprés", "Media Distancia", MD, REG, R11–R17, RG1, RL4, RT1, ER…) */
export const isRegionalTrain = (train: Trainish) =>
  /regional|media distancia|ómnibus|omnibus|ferrobús|ferrobus|semidirecto|tranvía/i.test(String(train.type_name || "")) ||
  /^(MD|REG|REGIONAL|R1[1-7]|RG\d|RL\d|RT\d|ER\d*|OMNIBUS|FERROBUS|SEMIDIRECTO|TRANVIA)$/i.test(String(train.type_code || "").trim());

/** ¿Larga distancia? (AVE, Avlo, Alvia, Intercity, Euromed, Talgo, Trenhotel, Iryo, Ouigo, TGV…) */
export const isLongDistanceTrain = (train: Trainish) =>
  !isCommuterTrain(train) && !isRegionalTrain(train) &&
  (/\b(AVE|AVLO|ALVIA|INTERCITY|EUROMED|TALGO|TRENHOTEL|IRYO|OUIGO|INOUI|TGV|LARGA DISTANCIA)\b/i.test(String(train.type_name || "")) ||
    /^(AVE|AVLO|ALVIA|IC|INTERCITY|EUROMED|EMD|TALGO|TRENHOTEL|IRYO|OUIGO|INOUI|TGV|LD)$/i.test(String(train.type_code || "").trim()));

/** Avant (alta velocidad de Media Distancia): a efectos de billetes, como un regional. */
const isAvant = (train: Trainish) => /\bAVANT\b/i.test(`${train.type_name || ""} ${train.type_code || ""}`);

const FARE_NOTICE: Record<"regional" | "long", Record<string, string>> = {
  regional: {
    es: "Para este tren no son válidos los billetes o abonos de Cercanías.",
    ca: "Per aquest tren no són vàlids els bitllets o abonaments de Rodalies.",
    va: "Per a este tren no són vàlids els bitllets o abonaments de Rodalia.",
    en: "Cercanimías tickets and passes are not valid on this train.",
    fr: "Les billets et abonnements de banlieue ne sont pas valables dans ce train.",
    eu: "Tren honetan ez dira baliozkoak Aldiriko txartelak edo abonuak.",
    gl: "Para este tren non son válidos os billetes ou abonos de Cercanías.",
  },
  long: {
    es: "Para este tren no son válidos los billetes o abonos de Cercanías, ni los billetes o abonos de regionales.",
    ca: "Per aquest tren no són vàlids els bitllets o abonaments de Rodalies, ni els bitllets o abonaments de regionals.",
    va: "Per a este tren no són vàlids els bitllets o abonaments de Rodalia, ni els bitllets o abonaments de regionals.",
    en: "Cercanimías and regional tickets and passes are not valid on this train.",
    fr: "Les billets et abonnements de banlieue et régionaux ne sont pas valables dans ce train.",
    eu: "Tren honetan ez dira baliozkoak Aldiriko eta eskualdeko txartelak edo abonuak.",
    gl: "Para este tren non son válidos os billetes ou abonos de Cercanías, nin os billetes ou abonos de rexionais.",
  },
};

const SHORT_TRAIN_NOTICE: Record<string, string> = {
  es: "Tren corto.", ca: "Tren curt.", va: "Tren curt.", en: "Short train.", fr: "Train court.", eu: "Tren laburra.", gl: "Tren curto.",
};
const ACCESSIBLE_NOTICE: Record<string, string> = {
  es: "Tren accesible.", ca: "Tren accessible.", va: "Tren accessible.", en: "Accessible train.", fr: "Train accessible.", eu: "Tren irisgarria.", gl: "Tren accesible.",
};
// El aviso de tren corto es de seguridad: también va en la salida inmediata. El de accesible, solo en los avisos de salida previos.
const SHORT_TRAIN_TYPES = new Set<string>(["departures", "pre_departure", "ready_to_depart", "imminent_departure", "boarding", "platform_change", "ld_departure", "ld_boarding", "ld_ready_to_depart", "ld_imminent_departure"]);
const ACCESSIBLE_TYPES = new Set<string>(["departures", "pre_departure", "ld_departure", "platform_change"]);
const isOn = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";

/** Frases «tren corto» y «tren accesible» que se añaden al aviso; [] si el tren no las tiene o el aviso no las lleva. */
export function trainFlagNotices(train: Trainish, type: string, language = "es"): string[] {
  const out: string[] = [];
  if (isOn(train.short_train) && SHORT_TRAIN_TYPES.has(type)) out.push(SHORT_TRAIN_NOTICE[language] || SHORT_TRAIN_NOTICE.es);
  if (isOn(train.accessible) && ACCESSIBLE_TYPES.has(type)) out.push(ACCESSIBLE_NOTICE[language] || ACCESSIBLE_NOTICE.es);
  return out;
}

const PLACES_AND: Record<string, string> = { es: "y", ca: "i", va: "i", en: "and", fr: "et", eu: "eta", gl: "e" };

/** Lugares separados por comas, sin vacíos: «Jaén, Linares-Baeza». */
export const splitPlaces = (value?: string | null): string[] =>
  String(value ?? "").split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean);

/** «A y B» / «A, B y C»: con la conjunción del idioma («e» ante «i-» en castellano: «Jaén e Irún»). */
export function joinPlaces(places: string[], language = "es"): string {
  const list = places.map((p) => p.trim()).filter(Boolean);
  if (list.length <= 1) return list[0] ?? "";
  const last = list[list.length - 1];
  const conj = language === "es" && /^h?[ií](?![aeiouáéó])/i.test(last) ? "e" : PLACES_AND[language] || PLACES_AND.es;
  return `${list.slice(0, -1).join(", ")} ${conj} ${last}`;
}

/** Avisos de salida a los que se añade la frase de billetes no válidos (no a los de salida inmediata). */
const FARE_NOTICE_TYPES = new Set<string>(["departures", "pre_departure", "ready_to_depart", "standing_by", "ready_for_boarding", "boarding", "platform_change", "ld_departure", "ld_boarding", "ld_ready_to_depart"]);

/**
 * Frase de billetes no válidos para el tren: regionales (y Avant) → no valen los de Cercanías;
 * larga distancia → no valen ni los de Cercanías ni los de regionales. "" si no aplica.
 */
export function fareNotice(train: Trainish, type: string, language = "es"): string {
  if (!FARE_NOTICE_TYPES.has(type)) return "";
  const kind = isLongDistanceTrain(train) ? "long" : isRegionalTrain(train) || isAvant(train) ? "regional" : null;
  if (!kind) return "";
  return FARE_NOTICE[kind][language] || FARE_NOTICE[kind].es;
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

const hasValue = (v?: string | null) => {
  const t = String(v ?? "").trim();
  return t !== "" && t !== "-" && t !== "?";
};

const PENDING_PLATFORM: Record<string, string> = {
  es: "pendiente de asignar", ca: "pendent d'assignar", va: "pendent d'assignar", en: "to be confirmed",
  fr: "à confirmer", eu: "zehazteke", gl: "pendente de asignar",
};

/**
 * Sin vía o sin sector no se dice "por la vía sin vía asignada": se quita esa
 * parte de la frase. Si la vía va en una frase sin coma antes (p. ej. "Cambio de
 * vía. … por la vía {platform}."), se dice "pendiente de asignar".
 */
function withoutMissingPlace(template: string, platform: string, sector: string, language: string, origin = "x"): string {
  let t = template;
  // Sin origen (el tren empieza aquí o no se sabe): fuera «, procedente de {origin}».
  if (!origin) t = t.replace(/,\s*[^,.]*\{origin\}[^,.]*(?=[,.])/g, "");
  if (!sector) t = t.replace(/,\s*[^,.:]*\{sector\}[^,.]*/g, "").replace(/\s*\{sector\}\s*/g, " ");
  if (!platform && t.includes("{platform}")) {
    // Cláusula inicial con la vía («Estacionado en vía {platform}, tren…»): se quita y se capitaliza lo que sigue.
    const lead = /^[^,.{]*\{platform\}[^,.{]*,\s*/.exec(t);
    if (lead) {
      const rest = t.slice(lead[0].length);
      return rest.charAt(0).toUpperCase() + rest.slice(1);
    }
    // Se quita la cláusula de la vía, salvo que arrastre el destino/origen (ahí se dice «vía pendiente»).
    const cut = t.replace(/,[^,.]*\{platform\}(?:,\s*[^,.]*\{sector\}[^,.]*)?/, (m) => (/\{(destination|origin|time)\}/.test(m) ? m : ""));
    t = cut.includes("{platform}") ? t.replace(/\{platform\}/g, PENDING_PLATFORM[language] || PENDING_PLATFORM.es) : cut;
  }
  return t;
}

/**
 * Datos que el tren puede no tener y que, si faltan, se preguntan antes de
 * anunciar (p. ej. los minutos de un retraso). Además, en una plantilla se puede
 * escribir {?lo_que_sea} para que se pregunte siempre ("{?motivo}").
 */
export const ASKABLE_PLACEHOLDERS: Record<string, string> = {
  delay: "Minutos de retraso",
  time: "Hora de salida (HH:MM)",
  destination: "Destino",
  origin: "Origen",
  stops: "Paradas (separadas por comas)",
};

/** Avisos de salida en los que «procedente de» es opcional: sin origen se omite, no se pregunta. */
const OPTIONAL_ORIGIN_TYPES = new Set<string>(["delay", "pre_departure", "departures", "cancelled", "ready_to_depart", "arrivals", "arriving", "at_platform"]);

/** Datos por preguntar para una plantilla y un tren: [{ key, label }]. */
export function placeholdersToAsk(template: string, train: Trainish, language = "es", type?: string): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  const seen = new Set<string>();
  const filled = trainVars(train, language);
  for (const m of template.matchAll(/\{(\??)(\w+)\}/g)) {
    const [, ask, key] = m;
    const id = ask ? `?${key}` : key;
    if (seen.has(id)) continue;
    seen.add(id);
    if (ask) out.push({ key: id, label: key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) });
    else if (key === "origin" && OPTIONAL_ORIGIN_TYPES.has(type || "")) continue; // sin origen se omite la cláusula
    else if (ASKABLE_PLACEHOLDERS[key] && !filled[key]) out.push({ key, label: ASKABLE_PLACEHOLDERS[key] });
    else if (key === "platform" && type === "platform_change" && !filled.platform) out.push({ key, label: "Nueva vía" });
  }
  return out;
}

/** «per Vilanova i la Geltrú» / «por …»: por dónde pasa el tren. Con más de este número de paradas no se nombran (trenes que paran en todas). */
const VIA_WORD: Record<string, string> = { es: "por", ca: "per", va: "per", gl: "por", en: "via", fr: "par" };
const MAX_VIA_STOPS = 4;

const STOPS_PHRASE: Record<string, [string, string]> = {
  es: ["con parada en", "con paradas en"], ca: ["amb parada a", "amb parades a"], va: ["amb parada a", "amb parades a"],
  en: ["stopping at", "stopping at"], fr: ["avec arrêt à", "avec arrêts à"], gl: ["con parada en", "con paradas en"], eu: ["", ""],
};

/** «A, B, C»: en megafonía las paradas van separadas solo por comas (una pausa entre cada una). */
export function joinStops(stops: string[] | null | undefined, _language = "es"): string {
  return (stops || []).map((s) => String(s).trim()).filter(Boolean).join(", ");
}

function trainVars(train: Trainish, language: string): Record<string, string> {
  const stopList = (train.stops || []).filter((x) => String(x).trim());
  const phrase = STOPS_PHRASE[language] || STOPS_PHRASE.es;
  return {
    // En Cercanías, Rodalies, regionales y Media Distancia no se dice el número de tren.
    number: isCommuterTrain(train) || isRegionalTrain(train) ? "" : bareNumber(train),
    service: serviceLabel(train, language),
    // Siempre el tipo («Rodalies», «Alvia Renfe»), nunca la línea: «Estacionat en via 5, Rodalies destinació…».
    service_name: serviceLabel(train, language, false),
    delay: delayMinutes(train),
    time: spokenTime(train.scheduled_time, language),
    type_name: train.type_name || "",
    type_code: train.type_code || "",
    operator: train.operator_name || "",
    // «Procedente de X y Y»: el campo del tren manda sobre el origen.
    origin: splitPlaces(train.from_places).length ? joinPlaces(splitPlaces(train.from_places), language) : train.origin || "",
    destination: train.destination || "",
    // "07" se dice "7": sin ceros a la izquierda en las vías numéricas.
    platform: hasValue(train.platform) ? String(train.platform).trim().replace(/^0+(?=\d)/, "") : "",
    // Varios sectores («A, B»): «A y B» / «A, B y C».
    sector: hasValue(train.sector) ? joinPlaces(splitPlaces(train.sector), language) : "",
    status: train.status || "",
    stops: joinStops(train.stops, language),
    // «con parada en X» / «con paradas en A, B y C»; vacío si el tren no tiene paradas (así no se pregunta)
    // «per A, B»: vacío sin paradas o con demasiadas (así no se pregunta ni se lee una lista larguísima).
    via_phrase: stopList.length && stopList.length <= MAX_VIA_STOPS && VIA_WORD[language] ? `${VIA_WORD[language]} ${joinStops(stopList, language)}` : "",
    stops_phrase: stopList.length && phrase[0] ? `${stopList.length === 1 ? phrase[0] : phrase[1]} ${joinStops(stopList, language)}` : "",
  };
}

/**
 * Rellena la plantilla. `answers` son los datos preguntados al usuario
 * (claves como "delay" o "?motivo") y tienen prioridad sobre los del tren.
 */
/** «sector A» → «sectores A y B»: la palabra, en plural cuando el tren para en varios sectores. */
const SECTOR_PLURAL: Record<string, [RegExp, string][]> = {
  es: [[/\bsector(?= \{sector\})/gi, "sectores"]], gl: [[/\bsector(?= \{sector\})/gi, "sectores"]],
  ca: [[/\bsector(?= \{sector\})/gi, "sectors"]], va: [[/\bsector(?= \{sector\})/gi, "sectors"]], en: [[/\bsector(?= \{sector\})/gi, "sectors"]],
  fr: [[/\bsecteur(?= \{sector\})/gi, "secteurs"]],
  eu: [[/\{sector\} sektorean/g, "{sector} sektoreetan"], [/\{sector\} sektorea\b/g, "{sector} sektoreak"]],
};
export function pluralSectors(template: string, language: string): string {
  let t = template;
  for (const [re, to] of SECTOR_PLURAL[language] || SECTOR_PLURAL.es) {
    t = t.replace(re, (m) => (to.startsWith("{") ? to : m[0] === "S" ? to[0].toUpperCase() + to.slice(1) : to));
  }
  return t;
}

export function renderTemplate(template: string, train: Trainish, language = "es", answers: Record<string, string> = {}): string {
  const vars: Record<string, string> = { ...trainVars(train, language) };
  if (splitPlaces(train.sector).length > 1) template = pluralSectors(template, language);
  for (const [k, v] of Object.entries(answers)) {
    if (String(v ?? "").trim() === "") continue;
    const val = String(v).trim();
    vars[k] = k === "platform" ? val.replace(/^0+(?=\d)/, "") : k === "time" ? spokenTime(val, language) : val;
  }
  return withoutMissingPlace(template, vars.platform, vars.sector, language, vars.origin)
    .replace(/\{(\??\w+)\}/g, (_, key) => vars[key] || "")
    // La una va en singular («a la 1 hora») y un solo minuto también («1 minut»).
    .replace(/\ba (?:les|las) (?=1 hora\b)/g, "a la ")
    .replace(/\b1 (minut|minuto)s\b/g, "1 $1")
    .replace(/\s+([,.])/g, "$1")
    .replace(/,(\s*,)+/g, ",")
    .replace(/,\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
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

/**
 * Avisos de salida de Rodalies/regionales de Catalunya: «R4 Manresa, via 3.» en catalán y «R4 Manresa, vía 3.» en castellano;
 * con paradas, «R2 Nord, Sant Vicenç de Calders, via 7, per Vilanova i la Geltrú.».
 */
const CATALAN_LINE_TEMPLATES: Record<string, Record<string, string>> = {
  ca: { departures: "{service} {destination}, via {platform}, {via_phrase}.", pre_departure: "{service} {destination}, via {platform}, {via_phrase}." },
  es: { departures: "{service} {destination}, vía {platform}, {via_phrase}.", pre_departure: "{service} {destination}, vía {platform}, {via_phrase}." },
};

export function getAnnouncementTemplate(config: Configish | null, mode: AnnouncementType | string, language?: string, train?: Trainish) {
  const lang = resolveDisplayLanguage(config, language);
  const templateMap = safeParse<Record<string, AnnouncementTemplates>>(config?.announce_templates_map, {});
  const byLang = templateMap[lang];
  const saved = byLang && typeof byLang === "object" ? (byLang as Record<string, string | undefined>)[mode] : undefined;
  if (saved && !isOldDefaultTemplate(saved, mode, lang)) return saved;
  // Plantilla antigua de un solo idioma (announce_departure/arrival): era en castellano,
  // así que solo vale para "es" y solo si alguien la personalizó.
  if (!saved && lang === "es" && (mode === "departures" || mode === "arrivals")) {
    const legacy = mode === "arrivals" ? config?.announce_arrival : config?.announce_departure;
    if (legacy && !isOldDefaultTemplate(legacy, mode, "es")) return legacy;
  }
  // Sin texto personalizado: los trenes de Rodalies/regionales de Catalunya, en catalán y castellano, usan el aviso corto.
  const short = CATALAN_LINE_TEMPLATES[lang]?.[mode];
  if (train && short && catalanLine(train)) return short;
  return defaultTemplate(mode, lang);
}

/** Textos por defecto de la versión anterior (es/ca): una copia guardada se trata como "por defecto". */
const PREVIOUS_DEFAULT_TEMPLATES: Record<string, Partial<AnnouncementTemplates>> = {
  "es": {
    "departures": "{service} {number}, con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.",
    "arrivals": "{service} {number}, procedente de {origin}, efectuará su llegada por la vía {platform}, sector {sector}.",
    "delay": "{service} {number}, con destino a {destination} circula con un retraso aproximado de {delay} minutos. Rogamos disculpen las molestias.",
    "cancelled": "{service} {number}, con destino a {destination} ha sido cancelado. Rogamos disculpen las molestias.",
    "platform_change": "Cambio de vía. {service} {number}, con destino a {destination} efectuará su salida por la vía {platform}.",
    "approaching": "Próxima llegada: {service} {number}, con destino a {destination}, por la vía {platform}, sector {sector}.",
    "arriving": "{service} {number}, procedente de {origin} está entrando por la vía {platform}, sector {sector}.",
    "at_platform": "{service} {number}, con destino a {destination} se encuentra en la vía {platform}.",
    "standing_by": "Estacionado en la vía {platform}, sector {sector}, {service} {number}, con destino a {destination}.",
    "ready_for_boarding": "{service} {number}, con destino a {destination}, vía {platform}, sector {sector}. Se ruega a los viajeros que se preparen para embarcar.",
    "boarding": "{service} {number}, con destino a {destination}, vía {platform}, sector {sector}. Está realizando el embarque.",
    "ready_to_depart": "{service} {number}, con destino a {destination}, estacionado en la vía {platform}, está a punto de efectuar su salida.",
    "imminent_departure": "{service} {number}, con destino a {destination} va a efectuar su salida inmediatamente.",
    "departing": "{service} {number}, con destino a {destination} está saliendo de la vía {platform}.",
    "departed": "{service} {number}, con destino a {destination} ha salido de la vía {platform}.",
    "terminates_here": "{service} {number}, procedente de {origin} finaliza aquí su recorrido. Rogamos a los viajeros que desembarquen.",
    "ld_departure": "{service} {number}, con destino a {destination}, con salida a las {time}, efectuará su salida por la vía {platform}, sector {sector}. Este tren efectúa parada en {stops}.",
    "ld_boarding": "{service} {number}, con destino a {destination}, con salida a las {time}. Está realizando el embarque por la vía {platform}, sector {sector}.",
    "ld_ready_to_depart": "{service} {number}, con destino a {destination}, con salida a las {time}, estacionado en la vía {platform}, va a efectuar su salida. Rogamos a los acompañantes que abandonen el tren.",
    "ld_imminent_departure": "{service} {number}, con destino a {destination} va a efectuar su salida inmediatamente por la vía {platform}. Rogamos a los acompañantes que abandonen el tren."
  },
  "ca": {
    "departures": "{service} {number}, amb destinació a {destination}, efectuarà la seva sortida per la via {platform}, sector {sector}.",
    "arrivals": "{service} {number}, procedent de {origin}, efectuarà la seva arribada per la via {platform}, sector {sector}.",
    "delay": "{service} {number}, amb destinació a {destination} circula amb un retard aproximat de {delay} minuts. Disculpeu les molèsties.",
    "cancelled": "{service} {number}, amb destinació a {destination} ha estat cancel·lat. Disculpeu les molèsties.",
    "platform_change": "Canvi de via. {service} {number}, amb destinació a {destination} efectuarà la seva sortida per la via {platform}.",
    "approaching": "Propera arribada: {service} {number}, amb destinació a {destination}, per la via {platform}, sector {sector}.",
    "arriving": "{service} {number}, procedent de {origin} està entrant per la via {platform}, sector {sector}.",
    "at_platform": "{service} {number}, amb destinació a {destination} es troba a la via {platform}.",
    "standing_by": "Estacionat a la via {platform}, sector {sector}, {service} {number}, amb destinació a {destination}.",
    "ready_for_boarding": "{service} {number}, amb destinació a {destination}, via {platform}, sector {sector}. Es prega als viatgers que es preparin per pujar al tren.",
    "boarding": "{service} {number}, amb destinació a {destination}, via {platform}, sector {sector}. S'està efectuant l'embarcament.",
    "ready_to_depart": "{service} {number}, amb destinació a {destination}, estacionat a la via {platform}, està a punt d'efectuar la sortida.",
    "imminent_departure": "{service} {number}, amb destinació a {destination} efectuarà la sortida immediatament.",
    "departing": "{service} {number}, amb destinació a {destination} està sortint de la via {platform}.",
    "departed": "{service} {number}, amb destinació a {destination} ha sortit de la via {platform}.",
    "terminates_here": "{service} {number}, procedent de {origin} finalitza aquí el seu recorregut. Preguem als viatgers que baixin del tren.",
    "ld_departure": "{service} {number}, amb destinació a {destination}, amb sortida a les {time}, efectuarà la sortida per la via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    "ld_boarding": "{service} {number}, amb destinació a {destination}, amb sortida a les {time}. S'està efectuant l'embarcament per la via {platform}, sector {sector}.",
    "ld_ready_to_depart": "{service} {number}, amb destinació a {destination}, amb sortida a les {time}, estacionat a la via {platform}, efectuarà la sortida. Preguem als acompanyants que baixin del tren.",
    "ld_imminent_departure": "{service} {number}, amb destinació a {destination} efectuarà la sortida immediatament per la via {platform}. Preguem als acompanyants que baixin del tren."
  }
};

/** Plantillas por defecto anteriores al estilo ADIF (es/ca/va): una copia guardada se actualiza sola. */
const PRE_ADIF_DEFAULT_TEMPLATES: Record<string, Partial<AnnouncementTemplates>> = {
  es: {
    departures: "{service} {number}, con destino a {destination}, efectuará su salida por vía {platform}, sector {sector}.",
    pre_departure: "{service} {number}, con destino a {destination}, con paradas en {stops}, efectuará su salida por vía {platform}, sector {sector}.",
    arrivals: "{service} {number}, procedente de {origin}, efectuará su entrada por vía {platform}, sector {sector}.",
    delay: "{service} {number}, con destino a {destination}, con salida prevista a las {time}, circula con un retraso aproximado de {delay} minutos. Rogamos disculpen las molestias.",
    cancelled: "{service} {number}, con destino a {destination}, con salida prevista a las {time}, ha sido cancelado. Rogamos disculpen las molestias.",
    platform_change: "Cambio de vía. {service} {number}, con destino a {destination} efectuará su salida por vía {platform}, sector {sector}.",
    approaching: "{service} {number}, con destino a {destination} va a efectuar su entrada por vía {platform}. Por favor, aléjense del borde del andén.",
    arriving: "{service} {number}, procedente de {origin} está efectuando su entrada por vía {platform}. Por favor, aléjense del borde del andén.",
    at_platform: "{service} {number}, con destino a {destination} se encuentra estacionado en vía {platform}.",
    standing_by: "{service} {number}, con destino a {destination}, estacionado en vía {platform}, sector {sector}.",
    ready_for_boarding: "{service} {number}, con destino a {destination}, con salida a las {time}, estacionado en vía {platform}, sector {sector}. Pueden acceder al andén.",
    boarding: "{service} {number}, con destino a {destination} está efectuando el embarque por vía {platform}, sector {sector}.",
    ready_to_depart: "{service} {number}, con destino a {destination}, estacionado en vía {platform}, va a efectuar su salida.",
    imminent_departure: "{service} {number}, con destino a {destination}, estacionado en vía {platform}, va a efectuar su salida inmediatamente. Por favor, no intenten acceder al tren.",
    departing: "{service} {number}, con destino a {destination} está efectuando su salida por vía {platform}. Por favor, aléjense del borde del andén.",
    departed: "{service} {number}, con destino a {destination} ha efectuado su salida.",
    terminates_here: "{service} {number}, procedente de {origin}, estacionado en vía {platform}, finaliza aquí su recorrido. Rogamos a los viajeros que abandonen el tren.",
    ld_departure: "{service} {number}, con destino a {destination}, con salida a las {time}, efectuará su salida por vía {platform}, sector {sector}. Este tren efectúa parada en {stops}.",
    ld_boarding: "{service} {number}, con destino a {destination}, con salida a las {time}, está efectuando el embarque por vía {platform}, sector {sector}. Les rogamos tengan preparados su billete y su documentación.",
    ld_ready_to_depart: "{service} {number}, con destino a {destination}, estacionado en vía {platform}, va a efectuar su salida. Rogamos a los acompañantes que abandonen el tren.",
    ld_imminent_departure: "{service} {number}, con destino a {destination}, estacionado en vía {platform}, va a efectuar su salida inmediatamente. Rogamos a los acompañantes que abandonen el tren.",
  },
  ca: {
    departures: "{service} {number}, amb destinació {destination}, efectuarà la sortida per la via {platform}, sector {sector}.",
    pre_departure: "{service} {number}, amb destinació {destination}, amb parades a {stops}, efectuarà la sortida per la via {platform}, sector {sector}.",
    arrivals: "{service} {number}, procedent de {origin}, efectuarà l'entrada per la via {platform}, sector {sector}.",
    delay: "{service} {number}, amb destinació {destination}, amb sortida prevista a les {time}, circula amb un retard aproximat de {delay} minuts. Disculpin les molèsties.",
    cancelled: "{service} {number}, amb destinació {destination}, amb sortida prevista a les {time}, ha estat cancel·lat. Disculpin les molèsties.",
    platform_change: "Canvi de via. {service} {number}, amb destinació {destination} efectuarà la sortida per la via {platform}, sector {sector}.",
    approaching: "{service} {number}, amb destinació {destination} efectuarà l'entrada per la via {platform}. Si us plau, allunyin-se de la vora de l'andana.",
    arriving: "{service} {number}, procedent de {origin} està efectuant l'entrada per la via {platform}. Si us plau, allunyin-se de la vora de l'andana.",
    at_platform: "{service} {number}, amb destinació {destination} es troba estacionat a la via {platform}.",
    standing_by: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, sector {sector}.",
    ready_for_boarding: "{service} {number}, amb destinació {destination}, amb sortida a les {time}, estacionat a la via {platform}, sector {sector}. Poden accedir a l'andana.",
    boarding: "{service} {number}, amb destinació {destination} està efectuant l'embarcament per la via {platform}, sector {sector}.",
    ready_to_depart: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà la sortida.",
    imminent_departure: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà la sortida immediatament. Si us plau, no intentin pujar al tren.",
    departing: "{service} {number}, amb destinació {destination} està efectuant la sortida per la via {platform}. Si us plau, allunyin-se de la vora de l'andana.",
    departed: "{service} {number}, amb destinació {destination} ha efectuat la sortida.",
    terminates_here: "{service} {number}, procedent de {origin}, estacionat a la via {platform}, finalitza aquí el seu recorregut. Preguem als viatgers que baixin del tren.",
    ld_departure: "{service} {number}, amb destinació {destination}, amb sortida a les {time}, efectuarà la sortida per la via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    ld_boarding: "{service} {number}, amb destinació {destination}, amb sortida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}. Preguem que tinguin preparats el bitllet i la documentació.",
    ld_ready_to_depart: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà la sortida. Preguem als acompanyants que baixin del tren.",
    ld_imminent_departure: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà la sortida immediatament. Preguem als acompanyants que baixin del tren.",
  },
  va: {
    departures: "{service} {number}, amb destinació {destination}, efectuarà l'eixida per la via {platform}, sector {sector}.",
    pre_departure: "{service} {number}, amb destinació {destination}, amb parades a {stops}, efectuarà l'eixida per la via {platform}, sector {sector}.",
    arrivals: "{service} {number}, procedent de {origin}, efectuarà l'entrada per la via {platform}, sector {sector}.",
    delay: "{service} {number}, amb destinació {destination}, amb eixida prevista a les {time}, circula amb un retard aproximat de {delay} minuts. Disculpen les molèsties.",
    cancelled: "{service} {number}, amb destinació {destination}, amb eixida prevista a les {time}, ha estat cancel·lat. Disculpen les molèsties.",
    platform_change: "Canvi de via. {service} {number}, amb destinació {destination} efectuarà l'eixida per la via {platform}, sector {sector}.",
    approaching: "{service} {number}, amb destinació {destination} efectuarà l'entrada per la via {platform}. Si us plau, allunyen-se de la vora de l'andana.",
    arriving: "{service} {number}, procedent de {origin} està efectuant l'entrada per la via {platform}. Si us plau, allunyen-se de la vora de l'andana.",
    at_platform: "{service} {number}, amb destinació {destination} es troba estacionat a la via {platform}.",
    standing_by: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, sector {sector}.",
    ready_for_boarding: "{service} {number}, amb destinació {destination}, amb eixida a les {time}, estacionat a la via {platform}, sector {sector}. Poden accedir a l'andana.",
    boarding: "{service} {number}, amb destinació {destination} està efectuant l'embarcament per la via {platform}, sector {sector}.",
    ready_to_depart: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà l'eixida.",
    imminent_departure: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà l'eixida immediatament. Si us plau, no intenten pujar al tren.",
    departing: "{service} {number}, amb destinació {destination} està efectuant l'eixida per la via {platform}. Si us plau, allunyen-se de la vora de l'andana.",
    departed: "{service} {number}, amb destinació {destination} ha efectuat l'eixida.",
    terminates_here: "{service} {number}, procedent de {origin}, estacionat a la via {platform}, finalitza aquí el seu recorregut. Preguem als viatgers que baixen del tren.",
    ld_departure: "{service} {number}, amb destinació {destination}, amb eixida a les {time}, efectuarà l'eixida per la via {platform}, sector {sector}. Aquest tren efectua parada a {stops}.",
    ld_boarding: "{service} {number}, amb destinació {destination}, amb eixida a les {time}, està efectuant l'embarcament per la via {platform}, sector {sector}. Preguem que tinguen preparats el bitllet i la documentació.",
    ld_ready_to_depart: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà l'eixida. Preguem als acompanyants que baixen del tren.",
    ld_imminent_departure: "{service} {number}, amb destinació {destination}, estacionat a la via {platform}, efectuarà l'eixida immediatament. Preguem als acompanyants que baixen del tren.",
  },
};

/** ¿Es una copia de una plantilla por defecto de versiones anteriores? (entonces se usa la actual) */
/** Textos por defecto sustituidos después del estilo ADIF: una copia guardada se actualiza sola. */
const SUPERSEDED_DEFAULT_TEMPLATES: Record<string, Partial<AnnouncementTemplates>> = {
  es: {
    ready_to_depart: "{service}, destino {destination}, {stops_phrase}, vía {platform}, sector {sector}, salida inmediata.",
    delay: "{service} {number}, destino {destination}, con salida a las {time}, circula con una demora estimada de {delay} minutos. Disculpen las molestias.",
    pre_departure: "{service}, destino {destination}, con paradas en {stops}, con salida a las {time}, vía {platform}, sector {sector}.",
  },
  ca: {
    ready_to_depart: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, sortida immediata.",
    delay: "{service} {number}, destinació {destination}, amb sortida a les {time}, circula amb una demora estimada de {delay} minuts. Disculpin les molèsties.",
    pre_departure: "{service}, destinació {destination}, amb parades a {stops}, amb sortida a les {time}, via {platform}, sector {sector}.",
  },
  va: {
    ready_to_depart: "{service}, destinació {destination}, {stops_phrase}, via {platform}, sector {sector}, eixida immediata.",
    delay: "{service} {number}, destinació {destination}, amb eixida a les {time}, circula amb una demora estimada de {delay} minuts. Disculpen les molèsties.",
    pre_departure: "{service}, destinació {destination}, amb parades a {stops}, amb eixida a les {time}, via {platform}, sector {sector}.",
  },
  en: {
    pre_departure: "{service} {number}, to {destination}, calling at {stops}, will depart from platform {platform}, sector {sector}.",
    delay: "{service} {number}, to {destination} is running approximately {delay} minutes late. We apologise for the inconvenience.",
    ready_to_depart: "{service} {number}, to {destination}, at platform {platform}, is about to depart.",
  },
  eu: {
    pre_departure: "{destination} helmuga duen {service} {number} trena, {stops} geltokietan geldituz, {platform} bidetik irtengo da, {sector} sektorean.",
    delay: "{destination} helmuga duen {service} {number} trenak {delay} minutu inguruko atzerapena du. Barkatu eragozpenak.",
    ready_to_depart: "{platform} bidean dagoen {destination} helmuga duen {service} {number} trena irteteko zorian dago.",
  },
  gl: {
    pre_departure: "{service} {number}, con destino a {destination}, con paradas en {stops}, sairá pola vía {platform}, sector {sector}.",
    delay: "{service} {number}, con destino a {destination} circula cun atraso aproximado de {delay} minutos. Desculpen as molestias.",
    ready_to_depart: "{service} {number}, con destino a {destination}, estacionado na vía {platform}, está a piques de saír.",
  },
};

const PREVIOUS_READY_TO_DEPART: Record<string, string> = {
  es: "Estacionado en vía {platform}, tren {service} con destino {destination}. ¡Va a efectuar su salida!",
  ca: "Estacionat a la via {platform}, tren {service} amb destinació {destination}. Efectuarà la seva sortida!",
  va: "Estacionat a la via {platform}, tren {service} amb destinació {destination}. Efectuarà la seua eixida!",
  en: "{service} train to {destination}, standing at platform {platform}. It is about to depart!",
  fr: "{service} {number}, à destination de {destination}, voie {platform}, va bientôt partir.",
  eu: "{destination} helmuga duen {service} trena, {platform} bidean geldirik dagoena, irteteko zorian dago!",
  gl: "Estacionado na vía {platform}, tren {service} con destino a {destination}. Vai efectuar a súa saída!",
};

function isOldDefaultTemplate(text: string, mode: string, lang: string): boolean {
  if (mode === "ready_to_depart" && PREVIOUS_READY_TO_DEPART[lang] === text.trim()) return true;
  if ((SUPERSEDED_DEFAULT_TEMPLATES[lang] as Record<string, string | undefined> | undefined)?.[mode] === text.trim()) return true;
  if ((PREVIOUS_DEFAULT_TEMPLATES[lang] as Record<string, string | undefined> | undefined)?.[mode] === text.trim()) return true;
  const preAdif = (PRE_ADIF_DEFAULT_TEMPLATES[lang] as Record<string, string | undefined> | undefined)?.[mode];
  if (preAdif && [preAdif, preAdif.replace("{number}, ", "{number} ")].includes(text.trim())) return true;
  const old = (LEGACY_DEFAULT_TEMPLATES[lang] as Record<string, string | undefined> | undefined)?.[mode];
  if (!old) return false;
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const t = norm(text);
  const prefixLess = (s: string) => s.replace(/^(Atención\.|Atenció\.|Attention\.|Adi\.)\s*(Tren|Train|Le train|O tren)?\s*/i, "");
  return [old, old.replace("{type_name}", "{service}")].some((v) => {
    const n = norm(v);
    return t === n || t === prefixLess(n);
  });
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

/**
 * Cómo se dice en voz alta lo que el motor de voz pronuncia mal. Solo afecta a lo que SUENA:
 * en pantalla se sigue viendo «IRYO» y «OUIGO». En francés e inglés se deja tal cual.
 */
const PRONUNCIATIONS: [RegExp, string][] = [
  [/\biryo\b/gi, "Irio"],
  [/\bouigo\b/gi, "Uigo"],
];
const PRONUNCIATION_LANGS = new Set(["es", "ca", "va", "gl", "eu"]);

/** Pronunciaciones de un solo idioma: en catalán «Rodalies» se dice «Rudalies». */
const LANG_PRONUNCIATIONS: Record<string, [RegExp, string][]> = {
  ca: [[/\brodalies\b/gi, "Rudalies"]],
};

export function spokenPronunciation(text: string, langCode?: string): string {
  const lang = langCode || "es";
  const own = LANG_PRONUNCIATIONS[lang] || [];
  const rules = PRONUNCIATION_LANGS.has(lang) ? [...PRONUNCIATIONS, ...own] : own;
  return rules.reduce((t, [pattern, spoken]) => t.replace(pattern, spoken), text);
}

/** Lo que se dice de verdad: números de tren en palabras («11213» → «once mil doscientos trece») y pronunciaciones. */
const finalSpeechText = (text: string, langCode?: string) => spokenPronunciation(spokenNumbers(text, langCode || "es"), langCode);

/**
 * Con voz del servidor, la dirección del audio de un anuncio, para generarlo antes de que toque.
 * Usa el mismo texto que announceTrain, así que la caché coincide. null con voces del navegador.
 */
export function announcementAudioUrl(train: Trainish, config: Configish | null, language: string, type: AnnouncementType): string | null {
  const lang = resolveDisplayLanguage(config, language);
  const voiceURI = getVoiceURIForLanguage(config, lang);
  if (!isOfflineVoiceURI(voiceURI)) return null;
  const text = announcementText(train, config, lang, type);
  return offlineSpeakUrl(offlineVoiceId(voiceURI!), finalSpeechText(text, lang));
}

export function speak(text: string, settings?: VoiceSettings, langCode?: string): SpeechHandle {
  const handle: SpeechHandle = {};
  text = finalSpeechText(text, langCode);
  if (isOfflineVoiceURI(settings?.voiceURI)) {
    // Voz sin conexión: el backend genera el audio con Piper.
    const audio = new Audio(offlineSpeakUrl(offlineVoiceId(settings!.voiceURI!), text));
    audio.volume = settings?.volume ?? 1;
    // Un perfil de megafonía («clasica.es») ya lleva su propia velocidad.
    audio.playbackRate = offlineVoiceId(settings!.voiceURI!).includes(".") ? 1 : settings?.rate ?? 1;
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      handle.onend?.();
    };
    // Si el servidor no da el audio, lo dice la voz del navegador: el aviso no se pierde.
    let fellBack = false;
    const fallback = () => {
      if (fellBack || currentAudio !== audio) return;
      fellBack = true;
      currentAudio = null;
      const h = speak(text, { ...settings!, voiceURI: "" }, langCode);
      h.onend = () => handle.onend?.();
      h.onerror = () => handle.onerror?.();
    };
    audio.onerror = fallback;
    audio.play().catch((err) => (err?.name === "NotAllowedError" ? handle.onerror?.() : fallback()));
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

/** Jingles de un display: uno antes de los trenes, otro antes de las incidencias y otro antes de los avisos generales. */
export type JingleSlot = "train" | "incident" | "general";
const INCIDENT_TYPES = new Set(["delay", "cancelled", "platform_change"]);
export const jingleSlotFor = (type: string): JingleSlot => (INCIDENT_TYPES.has(type) ? "incident" : "train");

/** Jingle del display para ese tipo de aviso; las incidencias, si no tienen el suyo, usan el de trenes. */
export function displayJingle(config: Configish | null, slot: JingleSlot): string | null {
  const j = config?.jingles;
  if (!j) return null;
  return j[slot] || (slot === "incident" ? j.train : undefined) || null;
}

/** Reproduce un audio de pre-anuncio y termina al acabar, al fallar o a los 20 s (nunca deja la cola colgada). */
export function playJingle(url: string, volume = 1): Promise<void> {
  return new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 20_000);
    try {
      const audio = new Audio(url.startsWith("http") ? url : `${API_URL}${url}`);
      audio.volume = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1));
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    } catch {
      done();
    }
  });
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
/** ¿Es la misma estación? (sin mayúsculas, tildes ni guiones; «Tarragona» = «TARRAGONA»). */
export function sameStation(a?: string | null, b?: string | null): boolean {
  const n = (v?: string | null) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();
  const x = n(a), y = n(b);
  return Boolean(x && y && x === y);
}

/** Texto completo de un anuncio de tren: plantilla rellena y avisos añadidos. */
function announcementText(train: Trainish, config: Configish | null, lang: string, mode: AnnouncementType, template?: string, answers: Record<string, string> = {}): string {
  const resolvedTemplate = template || getAnnouncementTemplate(config, mode, lang, train);
  // Con «Procedente de» escrito a mano se dice siempre; si no, un tren que sale de aquí no «procede» de aquí.
  const startsHere = splitPlaces(train.from_places).length === 0 && sameStation(train.origin, config?.station_name);
  const rendered = renderTemplate(resolvedTemplate, startsHere ? { ...train, origin: "" } : train, lang, answers);
  // Regionales y larga distancia: «Para este tren no son válidos los billetes o abonos de Cercanías…»
  const notice = fareNotice(train, mode, lang);
  const extra = [notice, ...trainFlagNotices(train, mode, lang)].filter((n) => n && !rendered.includes(n));
  return extra.length ? `${rendered} ${extra.join(" ")}` : rendered;
}

export function announceTrain(train: Trainish, config: Configish | null, template?: string, language?: string, type?: AnnouncementType, answers: Record<string, string> = {}, options: { playPre?: boolean } = {}): Promise<void> {
  const lang = resolveDisplayLanguage(config, language);
  const mode = type || (config?.mode === "arrivals" ? "arrivals" : "departures");
  const text = announcementText(train, config, lang, mode, template, answers);
  const vs = {
    ...loadVoiceSettings(config),
    voiceURI: getVoiceURIForLanguage(config, lang),
  };
  // Prioridad: el jingle del display para ese tipo de aviso, y si no, el del tipo de tren,
  // el del operador o el de la estación. Con varios idiomas solo suena antes del primero.
  const pre = options.playPre === false ? null : displayJingle(config, jingleSlotFor(mode)) || resolvePreAnnounce(train);
  return new Promise<void>((resolve) => {
    const doSpeak = () => {
      const h = speak(text, vs, lang);
      h.onend = () => resolve();
      h.onerror = () => resolve();
    };
    if (pre) playJingle(pre, vs.volume ?? 1).then(doSpeak);
    else doSpeak();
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
