import { fetchRoutes } from "../services/routeApi";
import type { Language } from "./i18n";

export const API_URL = (import.meta as any).env.VITE_API_URL ?? "http://localhost:4000";

// ── Autenticación del panel ────────────────────────────────────────────────
// La contraseña NUNCA va en el código: el panel la pide al entrar y la guarda
// solo durante la sesión de la pestaña (sessionStorage).
const AUTH_KEY = "rb-admin-auth";
const ORG_KEY = "rb-admin-org";
export const AUTH_REQUIRED_EVENT = "rb:auth-required";

const toBase64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary);
};

export const adminSession = {
  token(): string | null {
    try { return window.sessionStorage.getItem(AUTH_KEY); } catch { return null; }
  },
  save(username: string, password: string) {
    try { window.sessionStorage.setItem(AUTH_KEY, toBase64(`${username}:${password}`)); } catch { /* sin almacenamiento */ }
  },
  clear() {
    try {
      window.sessionStorage.removeItem(AUTH_KEY);
      window.sessionStorage.removeItem(ORG_KEY);
    } catch { /* sin almacenamiento */ }
  },
  /** Organización activa (cabecera X-Organization-Id de las rutas de datos). */
  org(): number | null {
    try {
      const v = Number(window.sessionStorage.getItem(ORG_KEY));
      return Number.isInteger(v) && v > 0 ? v : null;
    } catch { return null; }
  },
  setOrg(id: number | null) {
    try {
      if (id == null) window.sessionStorage.removeItem(ORG_KEY);
      else window.sessionStorage.setItem(ORG_KEY, String(id));
    } catch { /* sin almacenamiento */ }
  },
};

/** Cabeceras para el API de administración (credenciales + marca anti-CSRF). */
export function authHeaders(): Record<string, string> {
  const token = adminSession.token();
  const org = adminSession.org();
  return {
    "X-Requested-With": "railboard",
    ...(token ? { Authorization: `Basic ${token}` } : {}),
    ...(org != null ? { "X-Organization-Id": String(org) } : {}),
  };
}

/** Si el servidor rechaza las credenciales, se borran y se avisa al panel para pedirlas. */
function handleUnauthorized(response: Response) {
  if (response.status === 401) {
    adminSession.clear();
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }
  return response;
}

/** Comprueba usuario y contraseña contra el servidor sin guardarlos. */
export async function verifyAdminCredentials(username: string, password: string): Promise<boolean> {
  const response = await fetch(`${API_URL}/admin/auth/check`, {
    headers: { Authorization: `Basic ${toBase64(`${username}:${password}`)}`, "X-Requested-With": "railboard" },
  });
  return response.ok;
}

export type AdminUser = { id: number; username: string; is_platform_admin: boolean; active: boolean; email: string | null; last_login_at: string | null; created_at: string; organizations?: { id: number; name: string; role: OrgRole }[] };
export type OrgRole = "owner" | "admin" | "editor" | "viewer";
export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Administrador",
  editor: "Editor",
  viewer: "Solo lectura",
};
export type Organization = {
  id: number;
  name: string;
  is_default: boolean;
  role?: OrgRole;
  member_count?: number;
  train_count?: number;
  display_count?: number;
};
export type OrgMember = { id: number; username: string; active: boolean; role: OrgRole };
export type SessionInfo = { user: AdminUser; memberships: Organization[] };

export type LogoImportReport = {
  types: string[];
  lines: string[];
  operators: string[];
  stations?: string[];
  places?: string[];
  icons?: string[];
  /** Lo que no existía y se ha creado a partir del paquete. */
  created?: { types: string[]; operators: string[]; places?: string[]; icons?: string[] };
  skipped: { file: string; reason: string }[];
};

export type Train = {
  id: number;
  number: string;
  operator_id: number | null;
  operator_name?: string | null;
  operator_logo?: string | null;
  operator_pre_announce?: string | null;
  train_type_id: number | null;
  type_code?: string | null;
  type_name?: string | null;
  type_color?: string | null;
  type_logo?: string | null;
  type_pre_announce?: string | null;
  type_destination_icon?: string | null;
  origin: string;
  destination: string;
  stops: string[];
  scheduled_time: string;
  expected_time: string;
  platform: string;
  sector: string;
  observations?: string;
  station_id?: number | null;
  station_name?: string | null;
  station_short?: string | null;
  station_color?: string | null;
  station_pre_announce?: string | null;
  created_at?: string;
  sort_order?: number;
  icon_mode?: "none" | "operator" | "type" | "destination" | "custom";
  custom_icon_url?: string | null;
  custom_icon_file?: File;
  status:
  | "Scheduled" | "NextDeparture" | "ImminentDeparture" | "Arriving" | "Boarding" | "Delayed"
  | "Departed" | "Arrived" | "Cancelled";
  /** «Procedente de X y Y»: lugares que lee la megafonía en lugar del origen (separados por comas). */
  from_places?: string | null;
  /** Tren corto: no se llega a todos los sectores del andén. */
  short_train?: boolean | number | null;
  /** Tren accesible para personas con movilidad reducida. */
  accessible?: boolean | number | null;
};

export type Operator = { id: number; name: string; logo_url: string | null; pre_announce_ogg?: string | null };
export type TrainType = { id: number; code: string; name: string; color: string; logo_url: string | null; pre_announce_ogg?: string | null; destination_icon_url?: string | null };
export type TrainIcon = { id: number; name: string; icon_url: string; created_at?: string };
export type Route = {
  code: string;
  name: string;
  network: string;
  operator: string;
  color: string;
  headwayMin: number;
  platforms: string[];
  numbers: string[];
  stations: string[];
  notes?: string;
  typeCode?: string;
  turnbacks?: string[];
};
export type Place = { id: number; name: string; logo_url?: string | null };
export type StationCatalogEntry = { code: string; name: string; province: string; cercanias: boolean };
/** Ruta con coordenadas de sus paradas, para el mapa. */
export type RouteGeo = {
  code: string; name: string; network: string; operator: string; color: string;
  stations: number; located: number;
  points: { name: string; lat: number; lon: number }[];
};
export type Station = { id: number; uuid?: string; name: string; short: string; logo_url?: string | null; pre_announce_ogg?: string | null; color: string; sort_order: number };
export type DisplaySummary = { station: Station; config: Config; trains: Train[] };

export type Service = {
  id: number;
  number: string;
  operator_id: number | null;
  operator_name?: string | null;
  operator_logo?: string | null;
  train_type_id: number | null;
  train_type_code?: string | null;
  train_type_name?: string | null;
  train_type_color?: string | null;
  train_type_logo?: string | null;
  origin_place_id: number | null;
  origin_name?: string | null;
  destination_place_id: number | null;
  destination_name?: string | null;
  status: "Scheduled" | "In Progress" | "Completed" | "Cancelled";
  notes?: string | null;
  stops_count?: number;
  delay_minutes?: number;
  next_stop_id?: number | null;
  next_stop_name?: string | null;
  created_at?: string;
  started_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
};

export type ServiceStop = {
  id: number;
  service_id: number;
  station_id: number;
  station_name?: string;
  station_short?: string;
  station_color?: string;
  service_number?: string;
  stop_number: number;
  stop_type: "Origin" | "Stop" | "Pass" | "Destination";
  arrival_scheduled: string | null;
  arrival_expected: string | null;
  arrival_actual: string | null;
  departure_scheduled: string | null;
  departure_expected: string | null;
  departure_actual: string | null;
  state: "Scheduled" | "Arrived" | "Departed" | "Passed" | "Cancelled" | "Completed";
  platform: string | null;
  sector: string | null;
  delay_minutes: number;
  delay_locked: boolean;
  notes?: string | null;
};
export type Config = {
  /** Megafonía automática de este display: anuncia sola los cambios de sus trenes. */
  autoAnnounce?: boolean;
  /** Eventos que anuncia: pre_departure (5 min antes) | ready_to_depart (1 min antes) | imminent_departure (estado «Salida inmediata») | arriving (estado «Entrando en vía») | boarding | delay | cancelled | platform_change. */
  autoAnnounceEvents?: string[];
  /** Jingles / audios de pre-anuncio de este display (URLs /uploads/…). */
  jingles?: Partial<Record<"train" | "incident" | "general", string>>;
  /** Avisos generales aleatorios (andén/estación) cada X minutos aproximadamente. */
  randomAnnounce?: boolean;
  randomAnnounceMinutes?: number;
  randomAnnounceScopes?: ("platform" | "station" | "works")[];
  /** Avisos aleatorios editados, desactivados o añadidos en este display. */
  randomAnnounceTexts?: import("./ambientAnnouncements").AmbientTexts;
  station_name: string;
  /** mixed: llegadas y salidas en el mismo panel (Solari largo recorrido). */
  mode: "departures" | "arrivals" | "mixed" | "alternate";
  /** Con mode «alternate»: segundos de cada vista (salidas / llegadas). 30 por defecto. */
  alternateSeconds?: number;
  displayMode?: "single" | "multiple";
  /** Tipo de panel: "tft" (ADIF actual, por defecto), "led" (LED ámbar) o uno
   *  de los tipos recuperados del antiguo develop (ver pages/DisplayScreens). */
  /** Panel de paletas Solari: rótulo de los trenes de Cercanías. */
  solariTrainWord?: "TRANVIA" | "CERC";
  /** Salidas de largo recorrido Solari: columna «tren» rotulada o con el logo del tipo. */
  solariTrainCards?: "text" | "image" | "number";
  /** Paneles Solari: filas que se muestran (1, 2 u 8, por defecto). */
  solariRows?: number | string;
  /** Tablero LED de MP Electronics para ADIF: color de las filas. */
  adifLedColor?: "ambar" | "verde" | "rojo" | "naranja";
  /** Tablero LED de ADIF: lengua de los rótulos además del castellano (Eixides, Sortides...). */
  adifRegional?: "" | "ca" | "va" | "eu" | "gl";
  /** Indicador de andén de ADIF: el de Cercanías Madrid o el de Lleida (con reloj de agujas). */
  adifAndenModel?: "cercanias" | "lleida";
  /** Indicador de andén con reloj: la vía y la franja verde a la izquierda (reloj a la derecha) o al revés. */
  adifAndenSide?: "left" | "right";
  /** Monitor TFT de ADIF: el de Zaragoza-Delicias o el moderno, con reloj y avisos (Cataluña). */
  adifTftModel?: "zaragoza" | "moderno";
  /** Tablero LED AVE Madrid-Barcelona: cara blanca (2005-2006) o de ADIF, y rótulos en catalán. */
  aveFace?: "white" | "adif";
  aveCatalan?: boolean;
  /** Teleindicador de Metrovalencia: de cristal líquido (por defecto) o LED. */
  metroType?: "lcd" | "led" | "rojo" | "rojo_reloj";
  displayStyle?: "tft" | "led" | "solari_cercanias" | "solari_largo" | "adif_led" | "ave_led" | "page_anden" | "page_anden_dos_vias" | "page_vestibulo_2" | "page_vestibulo_4" | "metrovalencia" | "aesys" | "adif_anden" | "adif_tft" | "platform_vista" | "platform" | "train_info" | "clock" | "disruptions" | "bus" | "custom";
  /** Vía que muestra el panel de andén (vacío = la próxima salida). */
  screenPlatform?: string;
  routeRegion?: string;
  logo_url?: string;
  language?: string;
  languages?: Language[];
  footerText?: string;
  /** Avisos de texto libre por idioma (ver lib/notices.ts). */
  notice_es?: string;
  notice_ca?: string;
  notice_va?: string;
  notice_en?: string;
  notice_fr?: string;
  notice_eu?: string;
  notice_gl?: string;
  platformMin?: string;
  platformMax?: string;
  platformAllowEmpty?: boolean | string;
  sectorMin?: string;
  sectorMax?: string;
  sectorAllowEmpty?: boolean | string;
  showDestinationIcon?: boolean;
  // Styling
  bgColor?: string;
  headerBgColor?: string;
  headerTextColor?: string;
  rowBgColor?: string;
  altBgColor?: string;
  destinationFontSize?: string;
  countdownFontSize?: string;
  timeFormat?: "24h" | "12h";
  clockMode?: "real" | "fake";
  clockFakeTime?: string;
  clockFakeStepSeconds?: string;
  /** Lo fija el servidor al guardar la hora ficticia (ver lib/simClock.ts). */
  clockFakeAnchor?: string;
  /** Pide al servidor que el reloj ficticio vuelva a arrancar desde su hora. */
  clockFakeRestart?: boolean;
  /** Hora real del servidor al responder. */
  serverNow?: number;
  announce_departure?: string;
  announce_arrival?: string;
  announce_templates_map?: string;
  announce_presets?: string;
  tts_rate?: string;
  tts_pitch?: string;
  tts_volume?: string;
  tts_voice?: string;
  tts_voice_map?: string;
};

const json = (path: string, init?: RequestInit) =>
  fetch(`${API_URL}/admin${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(init?.headers as Record<string, string> || {}) },
  }).then(handleUnauthorized).then(async (r) => {
    if (r.ok) return r.status === 204 ? null : r.json();
    // try to parse JSON error body, fall back to text
    let body: any;
    try {
      body = await r.json();
    } catch (e) {
      body = await r.text();
    }
    const message = body && (body.error || body.message) ? (body.error || body.message) : String(body);
    const err: any = new Error(message);
    err.status = r.status;
    throw err;
  });

const authFetch = (path: string, init?: RequestInit) =>
  fetch(`${API_URL}/admin${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers as Record<string, string> || {}) },
  }).then(handleUnauthorized);

async function downloadBlob(path: string, filename: string, init?: RequestInit) {
  const response = await authFetch(path, init);
  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      message = body?.error || body?.message || message;
    } catch {
      try {
        message = await response.text();
      } catch {
        // keep fallback message
      }
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

export const api = {
  getConfig: (): Promise<Config> => json("/config"),
  setConfig: (c: Partial<Config>) =>
    json("/config", { method: "PUT", body: JSON.stringify(c) }),

  listTrains: (stationId?: number | string): Promise<Train[]> =>
    json(stationId != null ? `/trains?station_id=${stationId}` : "/trains"),
  reorderTrains: (ids: number[]) =>
    json("/trains/reorder", { method: "PUT", body: JSON.stringify({ ids }) }),
  createTrain: (t: Partial<Train>) => {
    const hasFile = (t as any).custom_icon_file;
    if (hasFile) {
      const fd = new FormData();
      Object.entries(t).forEach(([key, value]) => {
        if (key === "custom_icon_file") return;
        if (Array.isArray(value)) fd.append(key, JSON.stringify(value));
        else if (value != null) fd.append(key, String(value));
      });
      if (hasFile) fd.append("custom_icon", hasFile);
      return authFetch("/trains", { method: "POST", body: fd }).then((r) => r.json());
    }
    return json("/trains", { method: "POST", body: JSON.stringify(t) });
  },
  updateTrain: (id: number, t: Partial<Train>) => {
    const hasFile = (t as any).custom_icon_file;
    if (hasFile) {
      const fd = new FormData();
      Object.entries(t).forEach(([key, value]) => {
        if (key === "custom_icon_file") return;
        if (Array.isArray(value)) fd.append(key, JSON.stringify(value));
        else if (value != null) fd.append(key, String(value));
      });
      if (hasFile) fd.append("custom_icon", hasFile);
      return authFetch(`/trains/${id}`, { method: "PUT", body: fd }).then((r) => r.json());
    }
    return json(`/trains/${id}`, { method: "PUT", body: JSON.stringify(t) });
  },
  setStatus: (id: number, status: Train["status"]) =>
    json(`/trains/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  addDelay: (id: number, minutes: number) =>
    json(`/trains/${id}/delay`, { method: "PATCH", body: JSON.stringify({ minutes }) }),
  setPlatform: (id: number, platform: string, sector: string) =>
    json(`/trains/${id}/platform`, { method: "PATCH", body: JSON.stringify({ platform, sector }) }),
  deleteTrain: (id: number) => json(`/trains/${id}`, { method: "DELETE" }),
  clearTrains: (stationId?: number) =>
    json(stationId != null ? `/trains?station_id=${stationId}` : "/trains", { method: "DELETE", headers: { "X-Confirm": "yes" } }),
  /** Genera un tren; con `routeCode`, de esa ruta; con `region`, de las rutas que pasan por esa región (si no, una al azar de las del display). */
  generateRandomTrain: (stationId?: number, routeCode?: string, region?: string): Promise<Train> =>
    json("/generate-random-train", {
      method: "POST",
      body: JSON.stringify({
        ...(stationId != null ? { station_id: stationId } : {}),
        ...(routeCode ? { route_code: routeCode } : {}),
        // Región para esta generación (comunidad autónoma o red); si no, la del display.
        ...(region ? { region } : {}),
      }),
    }),
  generateTrainFromRoute: (code: string, options?: { operator_id?: number; observations?: string }): Promise<Train> =>
    json(`/trains/from-route/${encodeURIComponent(code)}`, { method: "POST", body: JSON.stringify(options || {}) }),

  listRoutes: (): Promise<Route[]> => fetchRoutes(),

  listOperators: (): Promise<Operator[]> => json("/operators"),
  createOperator: (name: string, logo?: File | null) => {
    const fd = new FormData();
    fd.append("name", name);
    if (logo) fd.append("logo", logo);
    return authFetch("/operators", { method: "POST", body: fd }).then((r) => r.json());
  },
  updateOperator: (id: number, name: string, logo?: File | null) => {
    const fd = new FormData();
    fd.append("name", name);
    if (logo) fd.append("logo", logo);
    return authFetch(`/operators/${id}`, { method: "PUT", body: fd }).then((r) => r.json());
  },
  deleteOperator: (id: number) => json(`/operators/${id}`, { method: "DELETE" }),
  uploadOperatorPre: (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`/operators/${id}/pre-announce`, { method: "POST", body: fd }).then((r) => r.json());
  },
  deleteOperatorPre: (id: number) => authFetch(`/operators/${id}/pre-announce`, { method: "DELETE" }),

  listTrainTypes: (): Promise<TrainType[]> => json("/train-types"),
  createTrainType: (code: string, name: string, color: string, logo?: File | null, destinationIcon?: File | null) => {
    const fd = new FormData();
    fd.append("code", code); fd.append("name", name); fd.append("color", color);
    if (logo) fd.append("logo", logo);
    if (destinationIcon) fd.append("destination_icon", destinationIcon);
    return authFetch("/train-types", { method: "POST", body: fd }).then((r) => r.json());
  },
  updateTrainType: (id: number, code: string, name: string, color: string, logo?: File | null, destinationIcon?: File | null) => {
    const fd = new FormData();
    fd.append("code", code); fd.append("name", name); fd.append("color", color);
    if (logo) fd.append("logo", logo);
    if (destinationIcon) fd.append("destination_icon", destinationIcon);
    return authFetch(`/train-types/${id}`, { method: "PUT", body: fd }).then((r) => r.json());
  },
  deleteTrainType: (id: number) => json(`/train-types/${id}`, { method: "DELETE" }),
  getRoutesGeo: (): Promise<RouteGeo[]> => json("/routes/geo"),
  /** Catálogo de estaciones de Renfe para elegir al crear un display (no crea nada). */
  getStationCatalog: (): Promise<StationCatalogEntry[]> => json("/stations/catalog"),
  /** Quita el logo de producto ("product") o el icono de línea ("line"); no se regenera solo. */
  removeTrainTypeLogo: (id: number, kind: "product" | "line"): Promise<TrainType[]> =>
    authFetch(`/train-types/${id}/logo/${kind}`, { method: "DELETE" }).then((r) => r.json()),
  /** Vuelve a generar el logo de RailBoard para ese tipo. */
  restoreTrainTypeLogo: (id: number, kind: "product" | "line"): Promise<TrainType[]> =>
    authFetch(`/train-types/${id}/logo/${kind}/restore`, { method: "POST" }).then((r) => r.json()),
  uploadTrainTypePre: (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`/train-types/${id}/pre-announce`, { method: "POST", body: fd }).then((r) => r.json());
  },
  deleteTrainTypePre: (id: number) => authFetch(`/train-types/${id}/pre-announce`, { method: "DELETE" }),

  // ---- TRAIN ICONS (Library) ----
  listTrainIcons: (): Promise<TrainIcon[]> =>
    json("/train-icons").then(r => r?.data || r || []),
  createTrainIcon: (name: string, file: File): Promise<TrainIcon> => {
    const fd = new FormData();
    fd.append("name", name);
    fd.append("icon", file);
    return authFetch("/train-icons", { method: "POST", body: fd }).then(r => r.json());
  },
  updateTrainIcon: (id: number, name: string, file?: File): Promise<TrainIcon> => {
    const fd = new FormData();
    fd.append("name", name);
    if (file) fd.append("icon", file);
    return authFetch(`/train-icons/${id}`, { method: "PUT", body: fd }).then(r => r.json());
  },
  deleteTrainIcon: (id: number) => json(`/train-icons/${id}`, { method: "DELETE" }),

  listStations: (): Promise<Station[]> => json("/stations"),
  createStation: (station: Partial<Station>) =>
    json("/stations", { method: "POST", body: JSON.stringify(station) }),
  updateStation: (id: number, station: Partial<Station>) =>
    json(`/stations/${id}`, { method: "PUT", body: JSON.stringify(station) }),
  deleteStation: (id: number) => json(`/stations/${id}`, { method: "DELETE" }),
  listDisplays: (): Promise<DisplaySummary[]> => json("/displays"),
  /** Configuración pública de un display, identificado por su UUID. */
  getStationDisplayConfig: (stationUuid: string): Promise<Config> =>
    fetch(`${API_URL}/api/stations/${encodeURIComponent(stationUuid)}/config`).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
  saveStationDisplayConfig: (stationId: number, config: Partial<Config>): Promise<Config> =>
    json(`/stations/${stationId}/config`, { method: "PUT", body: JSON.stringify(config) }),
  exportRailwayRoutes: () => downloadBlob("/routes/export", "railboard_routes.json"),
  /** Descarga los logos actuales en un .zip compatible con el importador. */
  exportLogos: () => downloadBlob("/logos/export", "railboard-logos.zip"),
  /** Importa un paquete .zip de logos (types/, lines/, operators/, stations/, places/, icons/). */
  importLogos: async (file: File): Promise<LogoImportReport> => {
    const fd = new FormData();
    fd.append("package", file);
    const response = await authFetch("/logos/import", { method: "POST", body: fd });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`);
    return body as LogoImportReport;
  },
  /** Importa horarios desde CSV (ver backend/src/services/scheduleImport.js). */
  /**
   * Mando del reloj de maqueta: Iniciar / Pausar / Reiniciar a la vez en todos los
   * displays de la organización con reloj ficticio.
   */
  clockControl: (action: "start" | "pause" | "restart", opts: { stationId?: number; time?: string; step?: string } = {}): Promise<{ clockFakeAnchor: string; clockFakeTime: string; displays: string[]; reactivated: number; serverNow: number }> =>
    json("/clock/control", { method: "POST", body: JSON.stringify({ action, ...opts }) }),
  importTrainsCsv: (csv: string, opts: { dryRun?: boolean; replace?: boolean; createStations?: boolean; solariMixed?: boolean; createTypes?: boolean } = {}): Promise<ScheduleImportReport> =>
    json("/trains/import", { method: "POST", body: JSON.stringify({ csv, ...opts }) }),
  exportTrains: (stationId?: number) =>
    downloadBlob(
      `/trains/export${stationId != null ? `?station_id=${stationId}` : ""}`,
      stationId != null ? `railboard_trains_station_${stationId}.json` : "railboard_trains.json",
    ),

  listPlaces: (): Promise<Place[]> => json("/places"),
  createPlace: (name: string, logo?: File | null) => {
    const fd = new FormData();
    fd.append("name", name);
    if (logo) fd.append("logo", logo);
    return authFetch("/places", { method: "POST", body: fd }).then((r) => r.json());
  },
  updatePlace: (id: number, name: string, logo?: File | null) => {
    const fd = new FormData();
    fd.append("name", name);
    if (logo) fd.append("logo", logo);
    return authFetch(`/places/${id}`, { method: "PUT", body: fd }).then((r) => r.json());
  },
  deletePlace: (id: number) => json(`/places/${id}`, { method: "DELETE" }),
  uploadStationPre: (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return authFetch(`/stations/${id}/pre-announce`, { method: "POST", body: fd }).then((r) => r.json());
  },
  deleteStationPre: (id: number) => authFetch(`/stations/${id}/pre-announce`, { method: "DELETE" }),
  /** Sube el jingle de un display para un tipo de aviso (OGG, Opus o MP3, máx. 5 MB). Devuelve la configuración. */
  uploadDisplayJingle: async (stationId: number, slot: "train" | "incident" | "general", file: File): Promise<Config> => {
    const fd = new FormData();
    fd.append("file", file);
    const r = await authFetch(`/stations/${stationId}/jingles/${slot}`, { method: "POST", body: fd });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
    return body as Config;
  },
  deleteDisplayJingle: async (stationId: number, slot: "train" | "incident" | "general"): Promise<Config> => {
    const r = await authFetch(`/stations/${stationId}/jingles/${slot}`, { method: "DELETE" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
    return body as Config;
  },

  seedTrains: (): Promise<Train[]> => json("/seed-trains", { method: "POST" }),

  // ---- MULTISTATION SERVICES ----
  listServices: (filters?: { status?: string; operator_id?: number }): Promise<Service[]> =>
    json("/services" + (filters ? `?${new URLSearchParams(filters as any).toString()}` : ""))
      .then(r => r?.data || r || []),
  createService: (svc: Partial<Service>) =>
    json("/services", { method: "POST", body: JSON.stringify(svc) })
      .then(r => r?.data || r),
  getService: (id: number): Promise<{ service: Service; stops: ServiceStop[]; events: any[] }> =>
    json(`/services/${id}`)
      .then(r => r?.data || r),
  updateService: (id: number, svc: Partial<Service>) =>
    json(`/services/${id}`, { method: "PATCH", body: JSON.stringify(svc) })
      .then(r => r?.data || r),
  deleteService: (id: number) => json(`/services/${id}`, { method: "DELETE" })
    .then(r => r?.data || r),
  cancelService: (id: number, reason?: string) =>
    json(`/services/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) })
      .then(r => r?.data || r),

  // Service stops
  getServiceStops: (serviceId: number): Promise<ServiceStop[]> =>
    json(`/services/${serviceId}/stops`)
      .then(r => r?.data || r || []),
  createServiceStop: (serviceId: number, stop: Partial<ServiceStop>) =>
    json(`/services/${serviceId}/stops`, { method: "POST", body: JSON.stringify(stop) })
      .then(r => r?.data || r),
  updateServiceStop: (serviceId: number, stopId: number, stop: Partial<ServiceStop>) =>
    json(`/services/${serviceId}/stops/${stopId}`, { method: "PATCH", body: JSON.stringify(stop) })
      .then(r => r?.data || r),
  deleteServiceStop: (serviceId: number, stopId: number) =>
    json(`/services/${serviceId}/stops/${stopId}`, { method: "DELETE" })
      .then(r => r?.data || r),
  reorderServiceStops: (serviceId: number, order: number[]) =>
    json(`/services/${serviceId}/stops/reorder`, { method: "POST", body: JSON.stringify({ order }) })
      .then(r => r?.data || r),

  // Stop operations
  markArrival: (stopId: number, actual_time: string, platform?: string) =>
    json(`/stops/${stopId}/arrival`, { method: "POST", body: JSON.stringify({ actual_time, platform }) })
      .then(r => r?.data || r),
  markDeparture: (stopId: number, actual_time: string) =>
    json(`/stops/${stopId}/departure`, { method: "POST", body: JSON.stringify({ actual_time }) })
      .then(r => r?.data || r),
  markPass: (stopId: number, actual_time: string) =>
    json(`/stops/${stopId}/pass`, { method: "POST", body: JSON.stringify({ actual_time }) })
      .then(r => r?.data || r),
  addStopDelay: (stopId: number, minutes: number, reason?: string) =>
    json(`/stops/${stopId}/delay`, { method: "POST", body: JSON.stringify({ minutes, reason }) })
      .then(r => r?.data || r),

  // Board display
  /** Tablero público de un display, identificado por su UUID. */
  getStationBoard: (stationUuid: string, mode?: "departures" | "arrivals" | "all"): Promise<any> =>
    fetch(`${API_URL}/api/stations/${encodeURIComponent(stationUuid)}/board${mode ? `?mode=${mode}` : ""}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
};

export function connectWS(onUpdate: () => void) {
  const url = API_URL.replace(/^http/, "ws") + "/ws";
  let ws: WebSocket | null = null;
  let stop = false;
  const listeners: Map<string, Set<(msg: any) => void>> = new Map();

  const open = () => {
    ws = new WebSocket(url);
    ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(ev.data);
        // Call generic update handler
        if (m.type === "update") onUpdate();
        // Call specific event listeners
        if (m.type && listeners.has(m.type)) {
          listeners.get(m.type)?.forEach(cb => cb(m));
        }
      } catch { /* noop */ }
    };
    ws.onclose = () => { if (!stop) setTimeout(open, 1500); };
    ws.onerror = () => ws?.close();
  };
  open();

  return {
    close: () => { stop = true; ws?.close(); },
    on: (eventType: string, callback: (msg: any) => void) => {
      if (!listeners.has(eventType)) listeners.set(eventType, new Set());
      listeners.get(eventType)!.add(callback);
      return () => listeners.get(eventType)?.delete(callback);
    },
  };
}

export function fileUrl(p: string | null | undefined) {
  if (!p) return null;
  return p.startsWith("http") ? p : `${API_URL}${p}`;
}

/** Usuarios de plataforma, sesión y organizaciones. */
export const usersApi = {
  session: () => json("/auth/check") as Promise<SessionInfo & { ok: boolean }>,
  list: () => json("/users") as Promise<AdminUser[]>,
  create: (data: { username: string; password: string; isPlatformAdmin: boolean; email?: string; sendInvite?: boolean }) =>
    json("/users", { method: "POST", body: JSON.stringify(data) }) as Promise<AdminUser & { invite?: "sent" | "failed" | "skipped" }>,
  /** «He olvidado mi contraseña» (público): respuesta siempre genérica. */
  requestReset: async (identifier: string): Promise<string> => {
    const r = await fetch(`${API_URL}/admin/auth/forgot`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "railboard" },
      body: JSON.stringify({ identifier }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
    return body.message as string;
  },
  update: (id: number, data: { active?: boolean; password?: string; isPlatformAdmin?: boolean; email?: string | null; username?: string }) =>
    json(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }) as Promise<AdminUser>,
  remove: (id: number) => json(`/users/${id}`, { method: "DELETE" }) as Promise<null>,
  /** Envía al correo del usuario un enlace para restablecer la contraseña. */
  sendReset: (id: number) =>
    json(`/users/${id}/reset-password`, { method: "POST" }) as Promise<{ sent: true; email: string }>,
  /** Canjea el token del enlace (público, sin sesión). */
  completeReset: async (token: string, password: string): Promise<void> => {
    const r = await fetch(`${API_URL}/admin/auth/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "railboard" },
      body: JSON.stringify({ token, password }),
    });
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${r.status}`);
    }
  },
};

export const orgsApi = {
  list: () => json("/organizations") as Promise<Organization[]>,
  create: (name: string) => json("/organizations", { method: "POST", body: JSON.stringify({ name }) }) as Promise<Organization>,
  rename: (id: number, name: string) =>
    json(`/organizations/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }) as Promise<Organization>,
  remove: (id: number, confirm: string) =>
    json(`/organizations/${id}`, { method: "DELETE", body: JSON.stringify({ confirm }) }) as Promise<null>,
  members: (id: number) => json(`/organizations/${id}/members`) as Promise<OrgMember[]>,
  addMember: (id: number, data: { username: string; password?: string; role: OrgRole }) =>
    json(`/organizations/${id}/members`, { method: "POST", body: JSON.stringify(data) }) as Promise<OrgMember>,
  setMemberRole: (id: number, userId: number, role: OrgRole) =>
    json(`/organizations/${id}/members/${userId}`, { method: "PATCH", body: JSON.stringify({ role }) }) as Promise<OrgMember>,
  removeMember: (id: number, userId: number) =>
    json(`/organizations/${id}/members/${userId}`, { method: "DELETE" }) as Promise<null>,
};

export interface ScheduleImportReport {
  rows: number;
  trains: number;
  skippedTerminus: number;
  stations: { name: string; station_id: number | null; trains: number; skipped: number }[];
  missingStations: string[];
  unknownTypes: string[];
  canCreateStations: boolean;
  canCreateTypes: boolean;
  errors: string[];
  dryRun?: boolean;
  imported?: number;
  createdStations?: string[];
  createdTypes?: string[];
}
