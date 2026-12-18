import { lazy, Suspense, useEffect, useMemo, useState, useRef } from "react";
import { Route as RouteIcon, Building2, Train as TrainIcon, Tags, MapPin, Monitor, Palette, Mic, Volume2, GitBranch, X, Info, Settings, Compass, Plus, LayoutList, MonitorSmartphone, Trash2, FileText, Pin, CheckCircle2, XCircle, RefreshCw, ExternalLink, Zap } from "lucide-react";
import { DISPLAY_STYLE_OPTIONS, usesScreenPlatform } from "../lib/displayStyles";
import { api, connectWS, fileUrl, type Config, type Place, type Train, type Route, type Operator, type TrainType, type Station, type DisplaySummary } from "../lib/api";
import { fetchNetworks, fetchRegions, fetchStations, reloadRailwayRoutes, type RailwayReloadStats } from "../services/routeApi";
import GenerationPanel from "../components/admin/GenerationPanel";
import ScheduleImportPanel from "../components/admin/ScheduleImportPanel";
import LogoImportPanel from "../components/admin/LogoImportPanel";
import ServicesPanel from "../components/admin/ServicesPanel";
import RoutesPanel from "../components/admin/RoutesPanel";
import WSLogPanel from "../components/admin/WSLogPanel";
import UsersPanel from "../components/admin/UsersPanel";
import { OrganizationsPanel, MembersPanel } from "../components/admin/OrganizationsPanel";
import { CatalogFilterBar, LogoActions, LogoPreview, originOptions } from "../components/admin/CatalogReview";
import NoticeFields from "../components/admin/NoticeFields";
import VoiceOptions from "../components/admin/VoiceOptions";
import RoutePicker from "../components/admin/RoutePicker";
import { loadOfflineVoices } from "../lib/offlineVoices";
const RouteMapPanel = lazy(() => import("../components/admin/RouteMapPanel"));
import { EMPTY_OPERATOR_FILTER, EMPTY_TYPE_FILTER, filterOperators, filterTrainTypes, logoOrigin, networkOfType, typeNetworks, type LogoOrigin } from "../lib/catalogFilters";
import { LANGUAGES, type Language } from "../lib/i18n";
import { speak, stopSpeaking, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_GROUPS, ANNOUNCEMENT_TYPE_LABELS, type AnnouncementTemplates, loadVoiceSettings, getVoices, defaultTemplate, getVoiceURIForLanguage, renderTemplate, type AnnouncePreset, type VoiceSettings } from "../lib/tts";
import { handleImgError } from "../lib/svgPlaceholder";
import { buildPlatformOptions, buildSectorOptions, platformLabel } from "../lib/trainOptions";
import { confirmDialog, promptDialog } from "../components/admin/dialogs";
import AdminShell, { ADMIN_SECTIONS, adminRootClass, adminSectionLabel, useAdminTheme, type AdminSection } from "../components/admin/AdminShell";

type TabType = AdminSection;

/** La sección activa vive en el hash (#trains) para poder enlazarla y conservarla al recargar. */
function tabFromHash(): TabType {
  const id = typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : "";
  return (ADMIN_SECTIONS as string[]).includes(id) ? (id as TabType) : "dashboard";
}

/** Etiquetas y colores de estado: mismo significado en todo el panel. */
const TRAIN_STATUS: Record<string, { label: string; className: string }> = {
  Scheduled: { label: "Programado", className: "bg-slate-100 text-slate-700" },
  NextDeparture: { label: "Próxima salida", className: "bg-sky-50 text-sky-800" },
  ImminentDeparture: { label: "Salida inmediata", className: "bg-orange-100 text-orange-800" },
  Arriving: { label: "Entrando en vía", className: "bg-emerald-50 text-emerald-800" },
  Boarding: { label: "Embarcando", className: "bg-teal-50 text-teal-800" },
  Delayed: { label: "Retrasado", className: "bg-amber-100 text-amber-800" },
  Advanced: { label: "Adelantado", className: "bg-blue-50 text-blue-900" },
  Cancelled: { label: "Cancelado", className: "bg-red-100 text-red-800" },
  Departed: { label: "Salido", className: "bg-slate-100 text-slate-500" },
  Arrived: { label: "Llegado", className: "bg-slate-100 text-slate-500" },
};
type NotificationType = "success" | "error" | "info";

interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
}

const TEST_TEXTS: Record<string, string> = {
  es: "Prueba de voz del sistema de megafonía. Velocidad, tono y volumen configurados correctamente.",
  ca: "Prova de veu del sistema de megafonia. Velocitat, to i volum configurats correctament.", va: "Prova de veu del sistema de megafonia. Velocitat, to i volum configurats correctament.",
  en: "Voice test of the public address system. Speed, pitch and volume configured correctly.",
  fr: "Test vocal du système de sonorisation. Vitesse, ton et volume configurés correctement.",
  eu: "Megafonia sistemaren ahots proba. Abiadura, tonua eta bolumena behar bezala konfiguratuta.",
  gl: "Proba de voz do sistema de megafonía. Velocidade, ton e volume configurados correctamente.",
};

type AnnouncementScenarioKey =
  | "departure"
  | "arrival"
  | "delay"
  | "cancelled"
  | "maintenance"
  | "platform_change"
  | "service_normal"
  | "welcome"
  | "closing"
  | "information";

const SAMPLE_DEPARTURE = {
  number: "03141",
  operator_name: "Renfe",
  type_name: "AVE",
  type_code: "AVE",
  origin: "Madrid Puerta de Atocha",
  destination: "Barcelona Sants",
  platform: "1",
  sector: "A",
  status: "Scheduled",
  stops: ["Zaragoza-Delicias", "Lleida"],
};

const SAMPLE_ARRIVAL = {
  number: "03142",
  operator_name: "Renfe",
  type_name: "AVE",
  type_code: "AVE",
  origin: "Barcelona Sants",
  destination: "Madrid Puerta de Atocha",
  platform: "4",
  sector: "B",
  status: "Scheduled",
  stops: ["Lleida", "Zaragoza-Delicias"],
};

const ANNOUNCEMENT_SCENARIOS: Array<{
  key: AnnouncementScenarioKey;
  label: Record<Language, string>;
  build: (language: Language) => string;
}> = [
  {
    key: "departure",
    label: { es: "Salida", ca: "Sortida", va: "Eixida", en: "Departure", fr: "Départ", eu: "Irteera", gl: "Saída" },
    build: (language) => renderTemplate(defaultTemplate("departures", language), SAMPLE_DEPARTURE, language),
  },
  {
    key: "arrival",
    label: { es: "Llegada", ca: "Arribada", va: "Arribada", en: "Arrival", fr: "Arrivée", eu: "Iritsiera", gl: "Chegada" },
    build: (language) => renderTemplate(defaultTemplate("arrivals", language), SAMPLE_ARRIVAL, language),
  },
  {
    key: "delay",
    label: { es: "Retraso", ca: "Retard", va: "Retard", en: "Delay", fr: "Retard", eu: "Atzerapena", gl: "Retraso" },
    build: (language) => ({
      es: "Atención. El tren AVE 123 con destino a Barcelona Sants presenta un retraso de 12 minutos por una incidencia en la infraestructura.",
      ca: "Atenció. El tren AVE 123 amb destinació a Barcelona Sants presenta un retard de 12 minuts per una incidència a la infraestructura.", va: "Atenció. El tren AVE 123 amb destinació a Barcelona Sants presenta un retard de 12 minuts per una incidència a la infraestructura.",
      en: "Attention. Train AVE 123 to Barcelona Sants is running 12 minutes late due to an infrastructure incident.",
      fr: "Attention. Le train AVE 123 à destination de Barcelone-Sants accuse un retard de 12 minutes en raison d’un incident d’infrastructure.",
      eu: "Adi. Barcelona Santsera doan AVE 123 trenak 12 minutuko atzerapena du azpiegiturako gorabehera baten ondorioz.",
      gl: "Atención. O tren AVE 123 con destino a Barcelona Sants leva un retraso de 12 minutos por unha incidencia na infraestrutura.",
    }[language]),
  },
  {
    key: "cancelled",
    label: { es: "Cancelación", ca: "Cancel·lació", va: "Cancel·lació", en: "Cancellation", fr: "Annulation", eu: "Ezeztapena", gl: "Cancelación" },
    build: (language) => ({
      es: "Atención. El tren AVE 123 ha sido cancelado por motivos operativos. Rogamos disculpen las molestias.",
      ca: "Atenció. El tren AVE 123 ha estat cancel·lat per motius operatius. Disculpeu les molèsties.", va: "Atenció. El tren AVE 123 ha estat cancel·lat per motius operatius. Disculpeu les molèsties.",
      en: "Attention. Train AVE 123 has been cancelled for operational reasons. We apologise for the inconvenience.",
      fr: "Attention. Le train AVE 123 a été annulé pour des raisons opérationnelles. Nous vous prions de nous excuser pour la gêne occasionnée.",
      eu: "Adi. AVE 123 trena arrazoi operatiboengatik ezeztatu da. Barkatu eragozpenak.",
      gl: "Atención. O tren AVE 123 foi cancelado por motivos operativos. Rogamos desculpen as molestias.",
    }[language]),
  },
  {
    key: "maintenance",
    label: { es: "Obras", ca: "Obres", va: "Obres", en: "Maintenance", fr: "Travaux", eu: "Mantentzea", gl: "Obras" },
    build: (language) => ({
      es: "Atención. Rogamos disculpen las molestias. Se están realizando trabajos de mantenimiento en la infraestructura.",
      ca: "Atenció. Disculpeu les molèsties. S’estan realitzant treballs de manteniment a la infraestructura.", va: "Atenció. Disculpeu les molèsties. S’estan realitzant treballs de manteniment a la infraestructura.",
      en: "Attention. We apologise for the inconvenience. Maintenance work is being carried out on the infrastructure.",
      fr: "Attention. Nous vous prions de nous excuser pour la gêne occasionnée. Des travaux de maintenance sont en cours sur l’infrastructure.",
      eu: "Adi. Barkatu eragozpenak. Azpiegituran mantentze lanak egiten ari dira.",
      gl: "Atención. Rogamos desculpen as molestias. Estanse realizando traballos de mantemento na infraestrutura.",
    }[language]),
  },
  {
    key: "platform_change",
    label: { es: "Cambio de vía", ca: "Canvi de via", va: "Canvi de via", en: "Platform change", fr: "Changement de voie", eu: "Nasa aldaketa", gl: "Cambio de vía" },
    build: (language) => ({
      es: "Atención. El tren AVE 123 efectuará su salida por la vía 4, sector B. Les rogamos consulten el panel.",
      ca: "Atenció. El tren AVE 123 efectuarà la sortida per la via 4, sector B. Consulteu el panell.", va: "Atenció. El tren AVE 123 efectuarà la eixida per la via 4, sector B. Consulteu el panell.",
      en: "Attention. Train AVE 123 will depart from platform 4, sector B. Please check the information board.",
      fr: "Attention. Le train AVE 123 partira voie 4, secteur B. Veuillez consulter le panneau.",
      eu: "Adi. AVE 123 trena 4. bidetik, B sektorean, irtengo da. Mesedez, kontsultatu panela.",
      gl: "Atención. O tren AVE 123 sairá pola vía 4, sector B. Consulten o panel informativo.",
    }[language]),
  },
  {
    key: "service_normal",
    label: { es: "Servicio normal", ca: "Servei normal", va: "Servei normal", en: "Normal service", fr: "Service normal", eu: "Zerbitzu arrunta", gl: "Servizo normal" },
    build: (language) => ({
      es: "Atención. Servicio habitual. No se registran incidencias en la circulación.",
      ca: "Atenció. Servei habitual. No es registren incidències en la circulació.", va: "Atenció. Servei habitual. No es registren incidències en la circulació.",
      en: "Attention. Normal service is operating. No incidents have been reported.",
      fr: "Attention. Service normal en cours. Aucun incident n’a été signalé.",
      eu: "Adi. Zerbitzu arrunta martxan dago. Ez da gorabeherarik jakinarazi.",
      gl: "Atención. Servizo normal en funcionamento. Non se rexistraron incidencias na circulación.",
    }[language]),
  },
  {
    key: "welcome",
    label: { es: "Bienvenida", ca: "Benvinguda", va: "Benvinguda", en: "Welcome", fr: "Bienvenue", eu: "Ongi etorri", gl: "Benvida" },
    build: (language) => ({
      es: "Bienvenidos a la estación. Mantengan su billete a mano y no crucen las vías.",
      ca: "Benvinguts a l’estació. Mantingueu el vostre bitllet a mà i no creueu les vies.", va: "Benvinguts a l’estació. Mantingueu el vostre bitllet a mà i no creueu les vies.",
      en: "Welcome to the station. Please keep your ticket handy and do not cross the tracks.",
      fr: "Bienvenue en gare. Gardez votre billet à portée de main et ne traversez pas les voies.",
      eu: "Ongi etorri geltokira. Gorde txartela eskura eta ez gurutzatu bideak.",
      gl: "Benvidos á estación. Manteñan o billete á man e non crucen as vías.",
    }[language]),
  },
  {
    key: "closing",
    label: { es: "Cierre", ca: "Tancament", va: "Tancament", en: "Closing", fr: "Fermeture", eu: "Itxiera", gl: "Peche" },
    build: (language) => ({
      es: "Atención. La estación va a cerrar en breve. Asegúrense de recoger todas sus pertenencias.",
      ca: "Atenció. L’estació tancarà en breu. Assegureu-vos de recollir totes les vostres pertinences.", va: "Atenció. L’estació tancarà en breu. Assegureu-vos de recollir totes les vostres pertinences.",
      en: "Attention. The station will close shortly. Please make sure you have all your belongings.",
      fr: "Attention. La gare va fermer prochainement. Veuillez vérifier que vous avez bien toutes vos affaires.",
      eu: "Adi. Geltokia laster itxiko da. Ziurtatu zure gauza guztiak jasotzen dituzula.",
      gl: "Atención. A estación vai pechar en breve. Asegúrense de recoller todas as súas pertenzas.",
    }[language]),
  },
  {
    key: "information",
    label: { es: "Información", ca: "Informació", va: "Informació", en: "Information", fr: "Information", eu: "Informazioa", gl: "Información" },
    build: (language) => ({
      es: "Atención. Para información adicional, consulten los paneles de salida o al personal de estación.",
      ca: "Atenció. Per a informació addicional, consulteu els panells de sortida o el personal de l’estació.", va: "Atenció. Per a informació addicional, consulteu els panells de eixida o el personal de l’estació.",
      en: "Attention. For further information, please check the departure boards or ask station staff.",
      fr: "Attention. Pour toute information complémentaire, veuillez consulter les panneaux de départ ou le personnel en gare.",
      eu: "Adi. Informazio gehiago nahi izanez gero, kontsultatu irteera panelak edo geltokiko langileak.",
      gl: "Atención. Para información adicional, consulten os paneis de saída ou ao persoal da estación.",
    }[language]),
  },
];

const normalizeStationName = (value: string) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const LANGUAGE_KEYS = Object.keys(LANGUAGES) as Language[];

type AnnouncementTemplateSet = AnnouncementTemplates;

type ValidationIssue = {
  level: "error" | "warning";
  title: string;
  detail: string;
};

type ImportedRouteSummary = {
  valid: boolean;
  routes: number;
  stations: number;
  networks: number;
  operators: number;
  issues: ValidationIssue[];
};

const buildTemplateDefaults = (language: Language): AnnouncementTemplateSet =>
  Object.fromEntries(ANNOUNCEMENT_TYPES.map((type) => [type, defaultTemplate(type, language)])) as AnnouncementTemplateSet;

const normalizeRouteKey = (value: string) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const normalizeDisplayLanguages = (config: Config | null): Language[] => {
  const langs = config?.languages?.length
    ? config.languages
    : [(config?.language as Language) ?? "es"];
  return Array.from(new Set(langs.map((language) => language as Language))).filter(Boolean);
};

function computeRouteValidation(routes: Route[], stations: Station[], displays: DisplaySummary[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();
  const duplicated = new Set<string>();

  routes.forEach((route) => {
    const codeKey = normalizeRouteKey(route.code);
    if (seen.has(codeKey)) duplicated.add(route.code);
    seen.add(codeKey);
    if (!route.name?.trim()) issues.push({ level: "error", title: `Ruta ${route.code}`, detail: "Falta el nombre de la ruta." });
    if (!route.network?.trim()) issues.push({ level: "error", title: `Ruta ${route.code}`, detail: "Falta la red ferroviaria." });
    if (!route.operator?.trim()) issues.push({ level: "error", title: `Ruta ${route.code}`, detail: "Falta el operador." });
    if (!Array.isArray(route.stations) || route.stations.length === 0) {
      issues.push({ level: "warning", title: `Ruta ${route.code}`, detail: "No tiene estaciones asociadas." });
    }
  });

  duplicated.forEach((code) => {
    issues.push({ level: "error", title: `Ruta duplicada`, detail: `Existe más de una ruta con el código ${code}.` });
  });

  if (stations.length === 0) {
    issues.push({ level: "warning", title: "Estaciones", detail: "No hay estaciones cargadas en el sistema." });
  }
  if (displays.length === 0) {
    issues.push({ level: "warning", title: "Displays", detail: "No hay displays configurados." });
  }

  return issues;
}

function summarizeImportedRoutes(raw: any): ImportedRouteSummary {
  const payload = Array.isArray(raw) ? raw : Array.isArray(raw?.routes) ? raw.routes : [];
  const issues: ValidationIssue[] = [];
  const validRoutes = (payload as any[]).filter((route: any) => {
    const required = ["code", "name", "network", "operator", "color", "headwayMin", "platforms", "numbers", "stations"];
    if (!route || typeof route !== "object") return false;
    for (const field of required) {
      if (!(field in route)) {
        issues.push({ level: "error", title: "Importación JSON", detail: `Falta el campo obligatorio "${field}" en una ruta.` });
        return false;
      }
    }
    return true;
  });

  const stations = new Set<string>();
  const networks = new Set<string>();
  const operators = new Set<string>();
  validRoutes.forEach((route: any) => {
    if (typeof route.network === "string") networks.add(route.network.trim());
    if (typeof route.operator === "string") operators.add(route.operator.trim());
    if (Array.isArray(route.stations)) {
      route.stations.forEach((station: string) => station && stations.add(String(station).trim()));
    }
  });

  return {
    valid: issues.filter((issue) => issue.level === "error").length === 0,
    routes: validRoutes.length,
    stations: stations.size,
    networks: networks.size,
    operators: operators.size,
    issues,
  };
}

export default function Admin() {
  const [config, setConfig] = useState<Config | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [displays, setDisplays] = useState<DisplaySummary[]>([]);
  const [displaysSaving, setDisplaysSaving] = useState<Record<number, boolean>>({});
  const [routes, setRoutes] = useState<Route[]>([]);
  const [routesLoading, setRoutesLoading] = useState(false);
  const [routesError, setRoutesError] = useState<string | null>(null);
  const [routeRegionFilter, setRouteRegionFilter] = useState("all");
  const [routeServiceFilter, setRouteServiceFilter] = useState("all");
  const [routeOperatorFilter, setRouteOperatorFilter] = useState("all");
  const [routeReloading, setRouteReloading] = useState(false);
  const [routeDatasetStats, setRouteDatasetStats] = useState<RailwayReloadStats | null>(null);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [importSourceName, setImportSourceName] = useState<string>("railboard_routes.json");
  const [importSummary, setImportSummary] = useState<ImportedRouteSummary | null>(null);
  const [importPreview, setImportPreview] = useState<string>("");
  const [importLoading, setImportLoading] = useState(false);
  const [trains, setTrains] = useState<Train[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [trainTypes, setTrainTypes] = useState<TrainType[]>([]);
  const [typeFilter, setTypeFilter] = useState(EMPTY_TYPE_FILTER);
  const [operatorFilter, setOperatorFilter] = useState(EMPTY_OPERATOR_FILTER);
  const filteredTypes = useMemo(() => filterTrainTypes(trainTypes, routes, typeFilter), [trainTypes, routes, typeFilter]);
  const typeNetworkOptions = useMemo(() => typeNetworks(trainTypes, routes), [trainTypes, routes]);
  const filteredOperators = useMemo(() => filterOperators(operators, operatorFilter), [operators, operatorFilter]);
  const typeLogoLabel = { product: "logo de producto", line: "icono de línea" } as const;
  const removeTypeLogo = async (tt: TrainType, kind: "product" | "line") => {
    const url = kind === "product" ? tt.logo_url : tt.destination_icon_url;
    const origin = logoOrigin(url);
    if (origin === "imported" || origin === "uploaded" || origin === "external") {
      const ok = await confirmDialog({
        title: `¿Quitar el ${typeLogoLabel[kind]} de ${tt.code}?`,
        message: "Es una imagen subida o importada. «Restaurar» pondrá el logo generado por RailBoard, no esta imagen.",
        danger: true,
      });
      if (!ok) return;
    }
    await runAction(`typeLogo-${tt.id}-${kind}`, async () => {
      setTrainTypes(await api.removeTrainTypeLogo(tt.id, kind));
      showNotification("success", "Logo quitado", `${tt.code}: ${typeLogoLabel[kind]}`);
    }, "No se pudo quitar el logo");
  };
  const restoreTypeLogo = (tt: TrainType, kind: "product" | "line") =>
    runAction(`typeLogo-${tt.id}-${kind}`, async () => {
      setTrainTypes(await api.restoreTrainTypeLogo(tt.id, kind));
      showNotification("success", "Logo restaurado", `${tt.code}: ${typeLogoLabel[kind]} generado`);
    }, "No se pudo restaurar el logo");
  const [modal, setModal] = useState<Notification | null>(null);
  const [editingTrain, setEditingTrain] = useState<Train | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Train>>({});
  const [editStopsText, setEditStopsText] = useState("");
  const [editingOperator, setEditingOperator] = useState<Operator | null>(null);
  const [editingType, setEditingType] = useState<TrainType | null>(null);
  // Audio de preaviso (gong/jingle antes de la locución) por operador y tipo
  const [operatorPre, setOperatorPre] = useState<File | null>(null);
  const [typePre, setTypePre] = useState<File | null>(null);
  const [operatorLogo, setOperatorLogo] = useState<File | null>(null);
  const [typeLogo, setTypeLogo] = useState<File | null>(null);
  const [typeDestinationIcon, setTypeDestinationIcon] = useState<File | null>(null);
  const [departureTmpl, setDepartureTmpl] = useState("");
  const [arrivalTmpl, setArrivalTmpl] = useState("");
  const [presets, setPresets] = useState<AnnouncePreset[]>([]);
  const [newPreset, setNewPreset] = useState({ label: "", text: "" });
  const [ttsVoiceMap, setTtsVoiceMap] = useState<Record<string, string>>({});
  const [templateMap, setTemplateMap] = useState<Record<string, AnnouncementTemplateSet>>({});
  const [voicePreviewLanguage, setVoicePreviewLanguage] = useState<Language>("es");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [voiceSample, setVoiceSample] = useState({
    type_name: "AVE", operator_name: "Renfe", number: "03141",
    origin: "Madrid Puerta de Atocha", destination: "Barcelona Sants",
    platform: "1", sector: "A", stops: "Zaragoza Delicias, Camp de Tarragona", status: "Scheduled",
    scheduled_time: "13:57", expected_time: "14:09",
  });
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>({ rate: 0.95, pitch: 1, volume: 1, voiceURI: "" });
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [announcementModalLanguage, setAnnouncementModalLanguage] = useState<Language>("es");
  const [announcementModalScenario, setAnnouncementModalScenario] = useState<AnnouncementScenarioKey>("service_normal");
  const [announcementModalText, setAnnouncementModalText] = useState("");
  const [activeTab, setActiveTabState] = useState<TabType>(tabFromHash);
  const { dark, toggle: toggleTheme } = useAdminTheme();
  const setActiveTab = (tab: TabType) => {
    setActiveTabState(tab);
    if (window.location.hash !== `#${tab}`) window.history.replaceState(null, "", `#${tab}`);
  };
  useEffect(() => {
    const onHash = () => setActiveTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [newPlace, setNewPlace] = useState("");
  const [autoGen, setAutoGen] = useState(false);
  const [autoInterval, setAutoInterval] = useState(5);
  const [selectedTrainStationId, setSelectedTrainStationId] = useState<number | null>(null);
  // Ref para que el refresco en directo (WebSocket) lea siempre la estación actual
  const selectedTrainStationIdRef = useRef<number | null>(null);
  useEffect(() => { selectedTrainStationIdRef.current = selectedTrainStationId; }, [selectedTrainStationId]);
  const autoRef = useRef<number | null>(null);

  // Escape cierra el modal abierto (de arriba abajo). Los diálogos de
  // confirmación capturan Escape antes, así que no se cierran ambos a la vez.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (announcementModalOpen) setAnnouncementModalOpen(false);
      else if (editingTrain) setEditingTrain(null);
      else if (editingOperator) { setEditingOperator(null); setOperatorLogo(null); setOperatorPre(null); }
      else if (editingType) { setEditingType(null); setTypeLogo(null); setTypeDestinationIcon(null); setTypePre(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Acciones asíncronas de botones: evita el doble envío y muestra el error si falla.
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const runAction = async (key: string, fn: () => Promise<void>, errorMessage: string) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } catch (err: any) {
      showNotification("error", "Error", err?.message || errorMessage);
    } finally {
      setBusyAction(null);
    }
  };

  /** Para manejadores que ya gestionan sus errores: solo bloquea el doble clic. */
  const guarded = (key: string, fn: () => Promise<void>) => async () => {
    if (busyAction) return;
    setBusyAction(key);
    try { await fn(); } finally { setBusyAction(null); }
  };

  const toastTimer = useRef<number | null>(null);
  const showNotification = (type: NotificationType, title: string, message: string) => {
    const id = Math.random().toString(36);
    setModal({ id, type, title, message });
    // Un aviso nuevo reinicia el temporizador (antes uno viejo cerraba el nuevo).
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setModal(null), type === "error" ? 6000 : 3500);
  };

  const refresh = async () => {
    setRoutesLoading(true);
    setRoutesError(null);
    try {
      const [c, stRows, pl, ro, op, tt, networkList, stationList, displayRows] = await Promise.all([
        api.getConfig(),
        api.listStations(),
        api.listPlaces(),
        api.listRoutes(),
        api.listOperators(),
        api.listTrainTypes(),
        fetchNetworks(),
        fetchStations(),
        api.listDisplays(),
      ]);
      const inferredStationId =
        selectedTrainStationId ??
        stRows.find((station) => normalizeStationName(station.name) === normalizeStationName(c.station_name || ""))?.id ??
        stRows[0]?.id ??
        null;
      const tr = await api.listTrains(inferredStationId ?? undefined);
      setConfig(c);
      setStations(stRows);
      setPlaces(pl);
      setRoutes(ro);
      setDisplays(displayRows);
      setTrains(tr);
      setOperators(op);
      setTrainTypes(tt);
      if (selectedTrainStationId == null && inferredStationId != null) {
        setSelectedTrainStationId(inferredStationId);
      }
      setRouteDatasetStats((prev) => ({
        success: true,
        routes: ro.length,
        stations: stationList.length,
        networks: networkList.length,
        reloadedAt: prev?.reloadedAt || new Date().toISOString(),
      }));
      setDepartureTmpl(c.announce_departure || defaultTemplate("departures"));
      setArrivalTmpl(c.announce_arrival || defaultTemplate("arrivals"));
      setPresets(JSON.parse(c.announce_presets || "[]"));
      setTtsVoiceMap(JSON.parse(c.tts_voice_map || "{}"));
      const parsedTemplateMap = JSON.parse(c.announce_templates_map || "{}");
      setTemplateMap(
        Object.fromEntries(
          LANGUAGE_KEYS.map((language) => {
            const current = parsedTemplateMap?.[language];
            return [
              language,
              Object.fromEntries(
                ANNOUNCEMENT_TYPES.map((type) => [type, current?.[type] || defaultTemplate(type, language)]),
              ) as AnnouncementTemplateSet,
            ];
          })
        )
      );
    } catch (error: any) {
      setRoutesError(error?.message || "No se pudieron cargar los datos");
    } finally {
      setRoutesLoading(false);
    }
  };

  /** Refresco ligero para avisos del servidor: trenes y trenes por display, sin tocar configuración. */
  const refreshLive = async () => {
    try {
      const [displayRows, tr] = await Promise.all([
        api.listDisplays(),
        api.listTrains(selectedTrainStationIdRef.current ?? undefined),
      ]);
      setTrains(tr);
      setDisplays((prev) =>
        displayRows.map((row) => {
          const local = prev.find((d) => d.station.id === row.station.id);
          return local ? { ...row, config: local.config } : row;
        }),
      );
    } catch {
      // Silencioso: el siguiente aviso o un refresco manual lo reintentará.
    }
  };

  useEffect(() => {
    refresh();
    const loadVoices = () => setVoices(getVoices());
    loadVoices();
    // Voces sin conexión del servidor (Piper), si están instaladas.
    loadOfflineVoices().then(loadVoices);
    window.speechSynthesis.onvoiceschanged = loadVoices;
    // Los avisos en directo solo refrescan datos vivos (trenes); nunca pisan
    // formularios con cambios sin guardar (idiomas, plantillas, voces…).
    const ws = connectWS(refreshLive);
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
      if (ws && typeof ws.close === "function") ws.close();
    };
  }, []);

  useEffect(() => {
    if (config) setVoiceSettings(loadVoiceSettings(config));
  }, [config]);

  useEffect(() => {
    if (selectedTrainStationId == null) return;
    api.listTrains(selectedTrainStationId)
      .then(setTrains)
      .catch(() => setTrains([]));
  }, [selectedTrainStationId]);

  useEffect(() => {
    if (autoGen) {
      autoRef.current = window.setInterval(async () => {
        try {
          await api.generateRandomTrain(selectedTrainStationId ?? undefined, undefined, localStorage.getItem("rb-gen-region") || undefined);
          await refreshLive();
        } catch (e: any) {
          // No reintentar en silencio: se detiene y se avisa una sola vez.
          setAutoGen(false);
          showNotification("error", "Generación automática detenida", e?.message || "No se pudo generar el tren");
        }
      }, Math.max(1000, autoInterval * 1000));
    } else {
      if (autoRef.current) {
        clearInterval(autoRef.current);
        autoRef.current = null;
      }
    }
    return () => {
      if (autoRef.current) {
        clearInterval(autoRef.current);
        autoRef.current = null;
      }
    };
  }, [autoGen, autoInterval, selectedTrainStationId]);

  const handleSaveConfig = async () => {
    try {
      await api.setConfig(config!);
      showNotification("success", "Guardado", "Configuración de estación actualizada");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo guardar");
    }
  };

  const handleSaveStyles = async () => {
    try {
      await api.setConfig(config!);
      showNotification("success", "Guardado", "Estilos actualizados");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudieron guardar");
    }
  };

  const handleDeletePlace = async (id: number) => {
    const place = places.find((p) => p.id === id);
    if (!(await confirmDialog({ title: `¿Eliminar el destino "${place?.name ?? ""}"?`, danger: true }))) return;
    try {
      await api.deletePlace(id);
      await refresh();
      showNotification("success", "Eliminado", "Destino eliminado");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo eliminar");
    }
  };

  const handleAddPlace = async () => {
    if (!newPlace.trim()) {
      showNotification("error", "Vacío", "Ingresa un nombre");
      return;
    }
    try {
      await api.createPlace(newPlace);
      setNewPlace("");
      await refresh();
      showNotification("success", "Agregado", `${newPlace} añadido`);
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo agregar");
    }
  };

  const [genRouteCode, setGenRouteCode] = useState("");
  // Región para generar (vacío = la del display). Se recuerda entre visitas.
  const [genRegion, setGenRegion] = useState(() => localStorage.getItem("rb-gen-region") || "");
  const [genRegions, setGenRegions] = useState<string[]>([]);
  useEffect(() => {
    fetchRegions().then(setGenRegions).catch(() => setGenRegions([]));
  }, []);
  useEffect(() => {
    localStorage.setItem("rb-gen-region", genRegion);
  }, [genRegion]);
  const handleGenerateRandomTrain = async () => {
    try {
      await api.generateRandomTrain(selectedTrainStationId ?? undefined, genRouteCode || undefined, genRegion || undefined);
      await refreshLive();
      showNotification("success", "Tren generado", "Nuevo tren agregado al panel");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo generar");
    }
  };

  const handleClearTrains = async () => {
    const stationName = stations.find((s) => s.id === selectedTrainStationId)?.name;
    const ok = await confirmDialog({
      title: selectedTrainStationId ? `¿Vaciar los trenes de ${stationName}?` : "¿Eliminar los trenes de TODOS los displays?",
      message: "Esta acción no se puede deshacer.",
      confirmLabel: "Vaciar",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.clearTrains(selectedTrainStationId ?? undefined);
      await refreshLive();
      showNotification("success", "Panel limpiado", selectedTrainStationId ? `Trenes eliminados en ${stationName}` : "Todos los trenes han sido eliminados");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudieron eliminar");
    }
  };

  const handleGenerateBoard = async () => {
    const current = trains.filter((t) => selectedTrainStationId == null || t.station_id === selectedTrainStationId).length;
    if (current > 0) {
      const ok = await confirmDialog({
        title: "¿Sustituir el panel?",
        message: `Se eliminarán los ${current} trenes actuales y se generarán 8 nuevos.`,
        confirmLabel: "Sustituir",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.clearTrains(selectedTrainStationId ?? undefined);
      for (let i = 0; i < 8; i++) {
        await api.generateRandomTrain(selectedTrainStationId ?? undefined, undefined, genRegion || undefined);
      }
      await refreshLive();
      showNotification("success", "Panel generado", "8 trenes con horarios escalonados");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo generar el panel");
    }
  };

  const handleGenerateOnePerDisplay = async () => {
    if (!stations.length) {
      showNotification("error", "Sin estaciones", "No hay estaciones disponibles");
      return;
    }
    try {
      for (const station of stations) {
        const stationTrains = await api.listTrains(station.id);
        if (stationTrains.length === 0) {
          await api.generateRandomTrain(station.id);
        }
      }
      await refreshLive();
      showNotification("success", "Displays cubiertos", "Cada display tiene al menos 1 tren");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo completar la generación por display");
    }
  };

  const handleAddDisplay = async () => {
    const nextIndex = stations.length + 1;
    // Catálogo de Renfe: sugerencias para el nombre; al crear, el servidor añade código y coordenadas.
    const catalog = await api.getStationCatalog().catch(() => []);
    const values = await promptDialog({
      title: "Nuevo display",
      confirmLabel: "Crear display",
      fields: [
        { name: "name", label: "Nombre", defaultValue: `Display ${nextIndex}`, required: true, maxLength: 80, suggestions: catalog.map((c) => c.name) },
        { name: "short", label: "Nombre corto", defaultValue: `Display ${nextIndex}`, maxLength: 18 },
      ],
    });
    if (!values) return;
    const name = values.name;
    const short = values.short || name.slice(0, 18);
    try {
      await api.createStation({
        name: name.trim() || `Display ${nextIndex}`,
        short: short.trim() || name.trim() || `Display ${nextIndex}`,
        color: "#1A3254",
      });
      await refresh();
      showNotification("success", "Display creado", name.trim() || `Display ${nextIndex}`);
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo crear el display");
    }
  };

  const handleDeleteDisplay = async (station: Station) => {
    if (stations.length <= 1) {
      showNotification("error", "Bloqueado", "Debe existir al menos un display");
      return;
    }
    const confirmed = await confirmDialog({
      title: `¿Eliminar el display "${station.short || station.name}"?`,
      message: "Se eliminarán también su configuración y sus trenes.",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.deleteStation(station.id);
      if (selectedTrainStationId === station.id) {
        setSelectedTrainStationId(stations.find((s) => s.id !== station.id)?.id ?? null);
      }
      await refresh();
      showNotification("success", "Display eliminado", station.short || station.name);
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo eliminar el display");
    }
  };

  const updateDisplayConfig = (stationId: number, patch: Partial<Config>) => {
    const nextPatch: Partial<Config> = { ...patch };
    if (Array.isArray((nextPatch as any).languages) && (nextPatch as any).languages.length > 0) {
      const languages = Array.from(new Set((nextPatch as any).languages as Language[]));
      nextPatch.languages = languages;
      nextPatch.language = languages[0];
    } else if (nextPatch.language && !("languages" in nextPatch)) {
      nextPatch.languages = [nextPatch.language as Language];
    }
    setDisplays((prev) =>
      prev.map((display) =>
        display.station.id === stationId
          ? { ...display, config: { ...display.config, ...nextPatch } }
          : display
      )
    );
  };

  const saveDisplayConfig = async (stationId: number) => {
    const display = displays.find((item) => item.station.id === stationId);
    if (!display) return;
    try {
      setDisplaysSaving((prev) => ({ ...prev, [stationId]: true }));
      // Save station name to station record if changed
      const cfgName = display.config.station_name?.trim();
      if (cfgName && cfgName !== display.station.name && cfgName !== display.station.short) {
        await api.updateStation(stationId, { name: cfgName, short: cfgName });
      }
      await api.saveStationDisplayConfig(stationId, display.config);
      await refresh();
      showNotification("success", "Display guardado", display.station.short || display.station.name);
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo guardar la configuración del display");
    } finally {
      setDisplaysSaving((prev) => ({ ...prev, [stationId]: false }));
    }
  };

  const handleNewTrain = () => {
    const station = stations.find(s => s.id === selectedTrainStationId);
    setEditFormData({
      number: "",
      origin: station?.short || config?.station_name || "",
      destination: "",
      scheduled_time: "12:00",
      expected_time: "12:00",
      platform: "",
      sector: "",
      status: "Scheduled" as Train["status"],
      observations: "",
      stops: [],
      station_id: selectedTrainStationId,
    });
    setEditingTrain({ id: 0 } as Train);
    setEditStopsText("");
  };

  const handleEditTrain = (train: Train) => {
    setEditingTrain(train);
    setEditFormData({ ...train });
    setEditStopsText((train.stops || []).join("\n"));
  };

  const handleSaveEditedTrain = async () => {
    if (!editingTrain) return;
    if (!String(editingTrain.number ?? "").trim() || !String(editingTrain.destination ?? "").trim()) {
      showNotification("error", "Faltan datos", "El número de tren y el destino son obligatorios.");
      return;
    }
    try {
      const stops = editStopsText
        .split(/[\r\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = { ...editFormData, stops, station_id: selectedTrainStationId ?? editFormData.station_id ?? null };
      if (editingTrain.id && editingTrain.id > 0) {
        await api.updateTrain(editingTrain.id, payload);
        showNotification("success", "Tren actualizado", "Los cambios se han guardado");
      } else {
        await api.createTrain(payload);
        showNotification("success", "Tren creado", "Nuevo tren agregado al panel");
      }
      await refreshLive();
      setEditingTrain(null);
      setEditStopsText("");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo guardar el tren");
    }
  };

  const handleDeleteTrain = async (trainId: number) => {
    if (!(await confirmDialog({ title: "¿Eliminar este tren?", danger: true }))) return;
    try {
      await api.deleteTrain(trainId);
      await refreshLive();
      showNotification("success", "Tren eliminado", "El tren ha sido removido del panel");
    } catch (err: any) {
      showNotification("error", "Error", err.message || "No se pudo eliminar el tren");
    }
  };

  const testSpeak = (text: string, language: Language = voicePreviewLanguage) => {
    const voiceURI = getVoiceURIForLanguage(
      config ? { ...config, tts_voice_map: JSON.stringify(ttsVoiceMap) } : null,
      language
    );
    // Una prueba nueva corta la anterior en lugar de encolarse detrás.
    stopSpeaking();
    const utterance = speak(
      text,
      {
        ...voiceSettings,
        voiceURI: voiceURI || voiceSettings.voiceURI,
      },
      language
    );
    setSpeaking(true);
    const done = () => setSpeaking(window.speechSynthesis.speaking);
    utterance.onend = done;
    utterance.onerror = done;
  };
  const cancelSpeak = () => {
    stopSpeaking();
    setSpeaking(false);
  };
  /** Tren de prueba para las plantillas (valores editables en la pestaña de voz). */
  const sampleTrain = {
    ...voiceSample,
    type_code: voiceSample.type_name,
    stops: voiceSample.stops.split(",").map((x) => x.trim()).filter(Boolean),
  };

  const buildAnnouncementText = (language: Language, scenario: AnnouncementScenarioKey) =>
    ANNOUNCEMENT_SCENARIOS.find((item) => item.key === scenario)?.build(language) || "";

  const openAnnouncementModal = () => {
    const language = voicePreviewLanguage;
    const scenario: AnnouncementScenarioKey = "service_normal";
    setAnnouncementModalLanguage(language);
    setAnnouncementModalScenario(scenario);
    setAnnouncementModalText(buildAnnouncementText(language, scenario));
    setAnnouncementModalOpen(true);
  };

  const selectAnnouncementLanguage = (language: Language) => {
    setAnnouncementModalLanguage(language);
    setAnnouncementModalText(buildAnnouncementText(language, announcementModalScenario));
  };

  const selectAnnouncementScenario = (scenario: AnnouncementScenarioKey) => {
    setAnnouncementModalScenario(scenario);
    setAnnouncementModalText(buildAnnouncementText(announcementModalLanguage, scenario));
  };

  const speakAnnouncementModal = () => {
    testSpeak(announcementModalText || buildAnnouncementText(announcementModalLanguage, announcementModalScenario), announcementModalLanguage);
  };

  const saveVoiceConfiguration = async () => {
    if (!config) return;
    const selectedTemplates = templateMap[voicePreviewLanguage] || buildTemplateDefaults(voicePreviewLanguage);
    try {
      await api.setConfig({
        tts_voice: config.tts_voice,
        tts_rate: config.tts_rate,
        tts_pitch: config.tts_pitch,
        tts_volume: config.tts_volume,
        tts_voice_map: JSON.stringify(ttsVoiceMap),
        announce_templates_map: JSON.stringify(templateMap),
        announce_departure: selectedTemplates.departures,
        announce_arrival: selectedTemplates.arrivals,
      });
      showNotification("success", "Guardado", "Voces y plantillas actualizadas");
    } catch (err: any) {
      showNotification("error", "Error", err.message);
    }
  };

  const handleReloadRailRoutes = async () => {
    const confirmed = await confirmDialog({
      title: "¿Recargar el dataset ferroviario?",
      message: "Se actualizarán las rutas, estaciones y redes disponibles.",
      confirmLabel: "Recargar",
    });
    if (!confirmed) return;
    try {
      setRouteReloading(true);
      const stats = await reloadRailwayRoutes();
      setRouteDatasetStats(stats);
      await refresh();
      showNotification("success", "Dataset recargado", `Rutas: ${stats.routes} · Estaciones: ${stats.stations} · Redes: ${stats.networks}`);
    } catch (error: any) {
      showNotification("error", "Error", error?.message || "No se pudo recargar el dataset ferroviario");
    } finally {
      setRouteReloading(false);
    }
  };

  const handleExportRailRoutes = async () => {
    try {
      await api.exportRailwayRoutes();
      showNotification("success", "Exportado", "El dataset ferroviario se ha descargado");
    } catch (error: any) {
      showNotification("error", "Error", error?.message || "No se pudo exportar el dataset");
    }
  };

  const handleExportTrains = async () => {
    try {
      await api.exportTrains(selectedTrainStationId ?? undefined);
      showNotification("success", "Exportado", selectedTrainStationId ? "Trenes del display descargados" : "Trenes descargados");
    } catch (error: any) {
      showNotification("error", "Error", error?.message || "No se pudieron exportar los trenes");
    }
  };

  const handleImportJsonFile = async (file: File | null) => {
    if (!file) return;
    setImportLoading(true);
    setImportSourceName(file.name);
    try {
      const text = await file.text();
      setImportPreview(text.slice(0, 6000));
      const parsed = JSON.parse(text);
      const summary = summarizeImportedRoutes(parsed);
      setImportSummary(summary);
      setActiveTab("validation");
      if (summary.valid) {
        showNotification("info", "Validación lista", `JSON cargado desde ${file.name}`);
      } else {
        showNotification("error", "JSON inválido", "Hay errores en el archivo importado");
      }
    } catch (error: any) {
      setImportSummary({
        valid: false,
        routes: 0,
        stations: 0,
        networks: 0,
        operators: 0,
        issues: [{ level: "error", title: "Importación JSON", detail: error?.message || "No se pudo leer el archivo" }],
      });
      setActiveTab("validation");
      showNotification("error", "Importación fallida", error?.message || "No se pudo cargar el JSON");
    } finally {
      setImportLoading(false);
    }
  };

  const lang = (config?.language as string) || "es";
  const editingTrainStationId = Number(editFormData.station_id ?? editingTrain?.station_id ?? selectedTrainStationId ?? null) || null;
  const editingTrainDisplayConfig = displays.find((item) => item.station.id === editingTrainStationId)?.config || config;
  const editingPlatformOptions = buildPlatformOptions(editingTrainDisplayConfig, []);
  const editingSectorOptions = buildSectorOptions(editingTrainDisplayConfig, []);

  const normalizeRouteText = (value: string) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const getRouteRegion = (route: Route) => {
    const haystack = normalizeRouteText(`${route.network} ${route.name}`);
    if (haystack.includes("valencia") || haystack.includes("valencia")) return "Comunitat Valenciana";
    if (haystack.includes("catalunya") || haystack.includes("cataluna")) return "Catalunya";
    if (haystack.includes("madrid")) return "Comunidad de Madrid";
    if (haystack.includes("murcia") || haystack.includes("alicante")) return "Región de Murcia / Alicante";
    if (haystack.includes("sevilla")) return "Andalucía (Sevilla)";
    if (haystack.includes("san sebastian")) return "País Vasco (San Sebastián)";
    if (haystack.includes("zaragoza")) return "Aragón";
    if (haystack.includes("cantabria")) return "Cantabria";
    if (haystack.includes("asturias")) return "Asturias";
    if (haystack.includes("bilbao")) return "País Vasco (Bilbao)";
    if (haystack.includes("galicia") || haystack.includes("ferrol")) return "Galicia";
    return route.network;
  };

  const getRouteService = (route: Route) => {
    const haystack = normalizeRouteText(`${route.network} ${route.name}`);
    if (haystack.includes("custom")) return "Custom";
    if (haystack.includes("larga distancia")) return "Larga Distancia";
    if (haystack.includes("media distancia")) return "Media Distancia";
    if (haystack.includes("cercanias") || haystack.includes("rodalies")) return "Cercanías / Rodalies";
    return "Otros";
  };

  const routeRegions = Array.from(new Set(routes.map(getRouteRegion))).sort((a, b) => a.localeCompare(b, "es"));
  const routeNetworks = Array.from(new Set(routes.map((route) => route.network))).sort((a, b) => a.localeCompare(b, "es"));
  const routeServices = Array.from(new Set(routes.map(getRouteService))).sort((a, b) => a.localeCompare(b, "es"));
  const routeOperators = Array.from(new Set(routes.map((route) => route.operator))).sort((a, b) => a.localeCompare(b, "es"));
  const filteredRoutes = routes.filter((route) => {
    const regionOk = routeRegionFilter === "all" || getRouteRegion(route) === routeRegionFilter;
    const serviceOk = routeServiceFilter === "all" || getRouteService(route) === routeServiceFilter;
    const operatorOk = routeOperatorFilter === "all" || route.operator === routeOperatorFilter;
    return regionOk && serviceOk && operatorOk;
  });
  const validationSummary = useMemo(
    () => computeRouteValidation(routes, stations, displays),
    [routes, stations, displays]
  );
  const dashboardKpis = [
    { label: "Rutas", value: routes.length, icon: RouteIcon },
    { label: "Estaciones", value: stations.length, icon: MapPin },
    { label: "Redes", value: new Set(routes.map((route) => route.network)).size, icon: GitBranch },
    { label: "Operadores", value: operators.length, icon: Building2 },
    { label: "Displays", value: displays.length, icon: Monitor },
    { label: "Trenes", value: trains.length, icon: TrainIcon },
  ];

  if (!config) {
    const failed = !routesLoading && routesError;
    return (
      <div className={`${adminRootClass(dark)} min-h-screen bg-slate-50 flex items-center justify-center p-4`}>
        {failed ? (
          <div role="alert" className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">No se pudo cargar el panel</h1>
            <p className="mt-2 text-sm text-slate-600">{routesError}. Comprueba que el servidor está en marcha.</p>
            <button
              onClick={refresh}
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="text-center" role="status">
            <div className="w-10 h-10 border-4 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto mb-4" aria-hidden="true"></div>
            <p className="text-slate-600">Cargando panel...</p>
          </div>
        )}
      </div>
    );
  }


  return (
    <AdminShell
      active={activeTab}
      onNavigate={setActiveTab}
      title={adminSectionLabel(activeTab)}
      subtitle={<>{config.station_name || "No configurada"} · {routes.length} rutas · {stations.length} estaciones</>}
      dark={dark}
      onToggleTheme={toggleTheme}
      actions={
        <>
          <button
            onClick={refresh}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-2 sm:px-3 sm:py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            aria-label="Recargar datos"
            title="Recargar datos"
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Recargar datos</span>
          </button>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 p-2 sm:px-3 sm:py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            aria-label="Ver display"
            title="Ver display"
          >
            <Monitor size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Display</span>
          </a>
        </>
      }
    >
        {/* Main Content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 space-y-6">
          {/* KPI Dashboard — solo en el Panel; en el resto de secciones estorba al contenido */}
          {activeTab === "dashboard" && (
          <section className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6" aria-label="Resumen">
            {dashboardKpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm flex items-center gap-3">
                  <div className="hidden sm:block rounded-lg bg-slate-100 p-2.5 text-slate-600 shrink-0">
                    <Icon size={20} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs sm:text-sm font-medium text-slate-500">{kpi.label}</p>
                    <p className="mt-0.5 text-xl sm:text-2xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
                  </div>
                </div>
              );
            })}
          </section>
          )}

        {/* Content Area */}
        <div className="space-y-6">
          {activeTab === "dashboard" && (
            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900">Estado del backend ferroviario</h3>
                      <p className="mt-2 text-sm text-slate-600">
                        Revisa rutas, estaciones, redes y validación antes de entrar en ediciones.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={handleReloadRailRoutes}
                        disabled={routeReloading}
                        className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {routeReloading ? "Recargando..." : "Recargar dataset"}
                      </button>
                      <button
                        onClick={() => setActiveTab("validation")}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                      >
                        Ver validación
                      </button>
                      <button
                        onClick={handleExportRailRoutes}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                      >
                        Exportar dataset
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Rutas, redes y estaciones</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Dataset completo: {filteredRoutes.length} de {routes.length} rutas visibles.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">Redes: {routeNetworks.length}</span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">Operadores: {routeOperators.length}</span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">Estaciones: {stations.length}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <div className="grid grid-cols-4 gap-px bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <div className="bg-white px-4 py-3">Ruta</div>
                        <div className="bg-white px-4 py-3">Red</div>
                        <div className="bg-white px-4 py-3">Operador</div>
                        <div className="bg-white px-4 py-3 text-right">Estaciones</div>
                      </div>
                      <div className="max-h-[32rem] overflow-auto">
                        {filteredRoutes.map((route) => (
                          <div key={route.code} className="grid grid-cols-4 gap-px border-t border-slate-100 bg-slate-100 text-sm">
                            <div className="bg-white px-4 py-3 font-medium text-slate-900">{route.code}</div>
                            <div className="bg-white px-4 py-3 text-slate-700">{route.network}</div>
                            <div className="bg-white px-4 py-3 text-slate-700">{route.operator}</div>
                            <div className="bg-white px-4 py-3 text-right font-semibold text-slate-900">{route.stations.length}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <h4 className="text-sm font-semibold text-slate-900">Redes ferroviarias</h4>
                        <div className="mt-3 flex flex-wrap gap-2 max-h-44 overflow-auto">
                          {routeNetworks.map((network) => (
                            <span key={network} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                              {network}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <h4 className="text-sm font-semibold text-slate-900">Estaciones del dataset</h4>
                        <div className="mt-3 max-h-64 overflow-auto space-y-2">
                          {stations.map((station) => (
                            <div key={station.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                              <div className="font-medium text-slate-900">{station.name}</div>
                              <div className="text-xs text-slate-500">
                                {station.short || "—"} · ID {station.id}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-base font-semibold text-slate-900">Carga de dataset</h3>
                  <p className="mt-2 text-sm text-slate-600">
                    Importa un JSON para validarlo localmente antes de recargar el dataset ferroviario.
                  </p>
                  <div className="mt-4 space-y-3">
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => handleImportJsonFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
                    />
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">Fuente</span>
                        <span className="font-mono font-medium text-slate-900">{importSourceName}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-slate-700">Rutas: <span className="font-semibold text-slate-900">{importSummary?.routes ?? routes.length}</span></div>
                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-slate-700">Estaciones: <span className="font-semibold text-slate-900">{importSummary?.stations ?? stations.length}</span></div>
                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-slate-700">Redes: <span className="font-semibold text-slate-900">{importSummary?.networks ?? new Set(routes.map((route) => route.network)).size}</span></div>
                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-slate-700">Operadores: <span className="font-semibold text-slate-900">{importSummary?.operators ?? operators.length}</span></div>
                      </div>
                    </div>
                    {importLoading && <p className="text-xs text-amber-600">Validando archivo...</p>}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-base font-semibold text-slate-900">Validación rápida</h3>
                  <div className="mt-4 space-y-3">
                    {validationSummary.length === 0 ? (
                      <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                        <p className="text-sm font-medium text-green-800">No se han detectado problemas</p>
                        <p className="mt-1 text-xs text-green-700">El dataset cargado está listo para usar.</p>
                      </div>
                    ) : (
                      validationSummary.slice(0, 6).map((issue, index) => (
                        <div key={`${issue.title}-${index}`} className={`rounded-lg border p-3 text-sm ${issue.level === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                          <div className="font-medium">{issue.title}</div>
                          <div className="mt-0.5 text-xs opacity-80">{issue.detail}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Station Tab */}
          {activeTab === "station" && (
            <div className="space-y-6">
              {/* Logo & Name */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Info size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Información
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Nombre de Estación
                    </label>
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={config.station_name}
                      onChange={(e) => setConfig({ ...config, station_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Modo
                    </label>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={config.mode}
                      onChange={(e) => setConfig({ ...config, mode: e.target.value as Config["mode"] })}
                    >
                      <option value="departures">Salidas</option>
                      <option value="arrivals">Llegadas</option>
                  <option value="mixed">Llegadas y salidas</option>
                  <option value="alternate">Alternar salidas y llegadas</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Displays
                    </label>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={config.displayMode || "multiple"}
                      onChange={(e) => setConfig({ ...config, displayMode: e.target.value as Config["displayMode"] })}
                    >
                      <option value="single">Solo un display</option>
                      <option value="multiple">Múltiples displays</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Language & Clock */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Settings size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Configuración
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Idioma
                    </label>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={(config.language as Language) ?? "es"}
                      onChange={(e) => setConfig({ ...config, language: e.target.value as Language })}
                    >
                      {Object.entries(LANGUAGES).map(([code, name]) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Tipo de Reloj
                    </label>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={config.clockMode || "real"}
                      onChange={(e) => setConfig({ ...config, clockMode: e.target.value as Config["clockMode"] })}
                    >
                      <option value="real">Sistema</option>
                      <option value="fake">Ficticio</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Hora (si ficticio)
                    </label>
                    <input
                      type="time"
                      step="1"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                      value={config.clockFakeTime || "12:00:00"}
                      onChange={(e) => setConfig({ ...config, clockFakeTime: e.target.value })}
                      disabled={(config.clockMode || "real") !== "fake"}
                    />
                  </div>
                </div>
              <div className="mt-4">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                    Pie de Pantalla
                  </label>
                  <input
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none transition"
                    placeholder="Texto que aparece en el pie de pantalla"
                    value={config.footerText || ""}
                    onChange={(e) => setConfig({ ...config, footerText: e.target.value })}
                  />
                </div>
                <div className="mt-4">
                  <NoticeFields config={config} onChange={(patch) => setConfig({ ...config, ...patch })} />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 mb-2 flex items-center gap-2">
                      <Mic size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Idiomas y TTS
                    </h3>
                    <p className="text-sm text-slate-600">
                      Edita voces por idioma, plantillas de anuncios y la voz global de respaldo.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab("voice")}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    Abrir editor TTS
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Idioma base</div>
                    <div className="text-slate-900 font-semibold mt-1">{LANGUAGES[(config.language as Language) || "es"]}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Voz global</div>
                    <div className="text-slate-900 font-semibold mt-1">{config.tts_voice ? "Configurada" : "Por defecto"}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Idiomas editables</div>
                    <div className="text-slate-900 font-semibold mt-1">{LANGUAGE_KEYS.length}</div>
                  </div>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={handleSaveConfig}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-6 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                >
                  Guardar estación
                </button>
              </div>

              {/* Station quick links */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Compass size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Estaciones y Accesos
                </h3>
                {stations.length === 0 ? (
                  <p className="text-slate-500 text-sm">No hay estaciones configuradas.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {stations
                      .slice()
                      .sort((a, b) => (a.sort_order - b.sort_order) || a.name.localeCompare(b.name, "es"))
                      .map((st) => (
                        <div key={st.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <div className="text-slate-900 font-semibold">{st.short || st.name}</div>
                          <div className="text-xs text-slate-500 mb-2">{st.name} · ID {st.id}</div>
                          <div className="flex gap-2">
                            <a
                              href={`/display/${st.uuid ?? st.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-800"
                            >
                              Abrir Display
                            </a>
                            <a
                              href={`/admin/displays/${st.id}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                            >
                              Configurar
                            </a>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Generation Panel */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <GenerationPanel
                  onRefresh={refreshLive}
                  autoGen={autoGen}
                  setAutoGen={setAutoGen}
                  autoInterval={autoInterval}
                  setAutoInterval={setAutoInterval}
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <ScheduleImportPanel onRefresh={refreshLive} />
              </div>
            </div>
          )}

          {/* Services Tab */}
          {activeTab === "services" && (
            <ServicesPanel />
          )}

          {/* Displays Tab */}
          {activeTab === "displays" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                      <Monitor size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Displays ({displays.length})
                    </h2>
                    <p className="text-sm text-slate-500 mt-1">
                      Configuración independiente y trenes asociados para cada estación.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button
                      onClick={handleAddDisplay}
                      className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                    >
                      + Añadir display
                    </button>
                    <button
                      onClick={guarded("genPerDisplay", handleGenerateOnePerDisplay)}
                      disabled={busyAction !== null}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      1 Tren por Display
                    </button>
                    <button
                      onClick={handleExportRailRoutes}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                    >
                      Exportar dataset
                    </button>
                  </div>
                </div>

                {displays.length === 0 ? (
                  <div className="text-center py-10">
                    <p className="text-slate-500">No hay displays para mostrar.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {displays
                      .slice()
                      .sort((a, b) => a.station.sort_order - b.station.sort_order || a.station.name.localeCompare(b.station.name, "es"))
                      .map((display) => {
                        const s = display.station;
                        const cfg = display.config;
                        const trainsForDisplay = display.trains || [];
                        return (
                      <div key={s.id} className="border border-slate-200 rounded-xl bg-white shadow-sm">
                        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="rounded-lg bg-slate-100 p-2 text-slate-600 shrink-0">
                              <Monitor size={18} />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-base font-semibold text-slate-900 truncate">{s.short || s.name}</h3>
                              <p className="text-xs text-slate-500 truncate">{s.name} · ID {s.id}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                             <span className={"inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium " + (cfg.mode === "arrivals" ? "bg-purple-100 text-purple-800" : "bg-blue-100 text-blue-800")}>
                              {cfg.mode === "arrivals" ? "Llegadas" : "Salidas"}
                            </span>
                            <span className="text-xs text-slate-400 tabular-nums">{trainsForDisplay.length} trenes</span>
                          </div>
                        </div>

                        <div className="p-5 space-y-4">
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={`/admin/displays/${s.id}`}
                              className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-800"
                            >
                              Abrir página
                            </a>
                            <a
                              href={`/display/${s.uuid ?? s.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                            >
                              Abrir Display
                            </a>
                            <a
                              href={`/admin/displays/${s.id}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                            >
                              Configurar
                            </a>
                            <button
                              onClick={() => handleDeleteDisplay(s)}
                              disabled={stations.length <= 1}
                              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Eliminar
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Nombre de la estación</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.station_name || ""}
                                  onChange={(e) => updateDisplayConfig(s.id, { station_name: e.target.value })}
                                />
                                <p className="mt-1 text-[11px] text-slate-400">Se usará en el display público y en el cabecero del panel.</p>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Modo</label>
                                <select
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.mode || "departures"}
                                  onChange={(e) => updateDisplayConfig(s.id, { mode: e.target.value as Config["mode"] })}
                                >
                                  <option value="departures">Salidas</option>
                                  <option value="arrivals">Llegadas</option>
                  <option value="mixed">Llegadas y salidas</option>
                  <option value="alternate">Alternar salidas y llegadas</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Tipo de panel</label>
                                <select
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.displayStyle || "tft"}
                                  onChange={(e) => updateDisplayConfig(s.id, { displayStyle: e.target.value as Config["displayStyle"] })}
                                >
                                  {DISPLAY_STYLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              </div>
                              {usesScreenPlatform(cfg.displayStyle) && (
                                <div>
                                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía del panel</label>
                                  <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" placeholder="Vacío = próxima salida" value={cfg.screenPlatform || ""} onChange={(e) => updateDisplayConfig(s.id, { screenPlatform: e.target.value })} />
                                </div>
                              )}
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Región / ciudad</label>
                                <select
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.routeRegion || ""}
                                  onChange={(e) => updateDisplayConfig(s.id, { routeRegion: e.target.value })}
                                >
                                  <option value="">Todas las regiones</option>
                                  {/* Las del servidor (comunidades autónomas y redes) y, si hace falta, la ya guardada */}
                                  {Array.from(new Set([...genRegions, ...(cfg.routeRegion ? [cfg.routeRegion] : [])])).map((region) => (
                                    <option key={region} value={region}>{region}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Idiomas</label>
                                <div className="flex flex-wrap gap-2 mb-2">
                                  {normalizeDisplayLanguages(cfg).map((language) => (
                                    <span key={language} className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                                      {LANGUAGES[language]}
                                    </span>
                                  ))}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {Object.entries(LANGUAGES).map(([code, name]) => {
                                    const language = code as Language;
                                    const active = normalizeDisplayLanguages(cfg).includes(language);
                                    const nextLanguages = active
                                      ? normalizeDisplayLanguages(cfg).filter((item) => item !== language)
                                      : Array.from(new Set([...normalizeDisplayLanguages(cfg), language]));
                                    return (
                                      <label
                                        key={code}
                                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition ${active ? "border-blue-200 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={active}
                                          onChange={(e) => updateDisplayConfig(s.id, {
                                            languages: e.target.checked ? Array.from(new Set([...normalizeDisplayLanguages(cfg), language])) : (nextLanguages.length ? nextLanguages : [language]),
                                            language: (e.target.checked ? Array.from(new Set([...normalizeDisplayLanguages(cfg), language])) : (nextLanguages.length ? nextLanguages : [language]))[0],
                                          })}
                                        />
                                        <span>{name}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                                <p className="mt-2 text-[11px] text-slate-400">El primer idioma es el principal. El display puede anunciar en varios idiomas.</p>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Reloj</label>
                                <select
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.clockMode || "real"}
                                  onChange={(e) => updateDisplayConfig(s.id, { clockMode: e.target.value as Config["clockMode"] })}
                                >
                                  <option value="real">Sistema</option>
                                  <option value="fake">Ficticio</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Hora ficticia</label>
                                <input
                                  type="time"
                                  step="1"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.clockFakeTime || "12:00:00"}
                                  onChange={(e) => updateDisplayConfig(s.id, { clockFakeTime: e.target.value })}
                                  disabled={(cfg.clockMode || "real") !== "fake"}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Logo / URL</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.logo_url || ""}
                                  onChange={(e) => updateDisplayConfig(s.id, { logo_url: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía mínima</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.platformMin || "1"}
                                  onChange={(e) => updateDisplayConfig(s.id, { platformMin: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía máxima</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.platformMax || "8"}
                                  onChange={(e) => updateDisplayConfig(s.id, { platformMax: e.target.value })}
                                />
                              </div>
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={cfg.platformAllowEmpty !== false}
                                  onChange={(e) => updateDisplayConfig(s.id, { platformAllowEmpty: e.target.checked })}
                                />
                                Permitir sin vía
                              </label>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Sector mínimo</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.sectorMin || "A"}
                                  onChange={(e) => updateDisplayConfig(s.id, { sectorMin: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Sector máximo</label>
                                <input
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                  value={cfg.sectorMax || "D"}
                                  onChange={(e) => updateDisplayConfig(s.id, { sectorMax: e.target.value })}
                                />
                              </div>
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={cfg.sectorAllowEmpty !== false}
                                  onChange={(e) => updateDisplayConfig(s.id, { sectorAllowEmpty: e.target.checked })}
                                />
                                Permitir sin sector
                              </label>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Fondo</label>
                                <input
                                  type="color"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 h-10 cursor-pointer"
                                  value={cfg.bgColor || "#050a14"}
                                  onChange={(e) => updateDisplayConfig(s.id, { bgColor: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Cabecera</label>
                                <input
                                  type="color"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 h-10 cursor-pointer"
                                  value={cfg.headerBgColor || "#BFEFD5"}
                                  onChange={(e) => updateDisplayConfig(s.id, { headerBgColor: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Texto cabecera</label>
                                <input
                                  type="color"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 h-10 cursor-pointer"
                                  value={cfg.headerTextColor || "#102341"}
                                  onChange={(e) => updateDisplayConfig(s.id, { headerTextColor: e.target.value })}
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Pie de pantalla</label>
                              <input
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                                value={cfg.footerText || ""}
                                onChange={(e) => updateDisplayConfig(s.id, { footerText: e.target.value })}
                              />
                            </div>
                            <NoticeFields config={cfg} onChange={(patch) => updateDisplayConfig(s.id, patch)} />

                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => saveDisplayConfig(s.id)}
                                disabled={!!displaysSaving[s.id]}
                                className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                              >
                                {displaysSaving[s.id] ? "Guardando..." : "Guardar display"}
                              </button>
                              <button
                                onClick={async () => {
                                  await api.generateRandomTrain(s.id);
                                  await refreshLive();
                                }}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                              >
                                Generar tren
                              </button>
                              <button
                                onClick={async () => {
                                  if (!(await confirmDialog({ title: `¿Vaciar los trenes de ${s.short || s.name}?`, message: "Esta acción no se puede deshacer.", confirmLabel: "Vaciar", danger: true }))) return;
                                  await api.clearTrains(s.id);
                                  await refreshLive();
                                }}
                                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                              >
                                Vaciar trenes
                              </button>
                            </div>

                            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                              <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-700">
                                Trenes del display
                              </div>
                              {trainsForDisplay.length === 0 ? (
                                <div className="px-4 py-6 text-slate-500 text-sm">
                                  No hay trenes asignados.
                                </div>
                              ) : (
                                <div className="divide-y divide-slate-200">
                                  {trainsForDisplay.slice(0, 5).map((train) => (
                                    <div key={train.id} className="px-4 py-3 flex items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="text-slate-900 font-semibold truncate">{train.number} · {train.destination}</div>
                                        <div className="text-xs text-slate-500">{train.scheduled_time} · {train.platform && train.platform !== "-" ? train.platform : "—"} · {TRAIN_STATUS[train.status]?.label ?? train.status}</div>
                                      </div>
                                      <button
                                        onClick={async () => {
                                          if (!(await confirmDialog({ title: `¿Eliminar el tren ${train.number}?`, danger: true }))) return;
                                          await api.deleteTrain(train.id);
                                          await refreshLive();
                                        }}
                                        className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Trains Tab */}
          {activeTab === "trains" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <TrainIcon size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Gestión de Trenes
                </h2>

                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-lg p-4 bg-white">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Acciones Rápidas</h3>
                    <div className="mb-4">
                      <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">Estación / Display</label>
                      <select
                        value={selectedTrainStationId ?? ""}
                        onChange={(e) => setSelectedTrainStationId(e.target.value ? Number(e.target.value) : null)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        {stations.map((station) => (
                          <option key={station.id} value={station.id}>
                            {station.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        onClick={handleNewTrain}
                        className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 gap-2"
                      >
                        <Plus size={16} aria-hidden="true" /> Añadir tren manual
                      </button>
                      <div className="sm:col-span-2">
                        <label htmlFor="gen-region" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Región de los trenes aleatorios</label>
                        <select
                          id="gen-region"
                          value={genRegion}
                          onChange={(e) => setGenRegion(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">La del display (o cualquiera)</option>
                          {genRegions.map((region) => (
                            <option key={region} value={region}>{region}</option>
                          ))}
                        </select>
                        <p className="mt-1 text-xs text-slate-500">
                          Una comunidad autónoma incluye todos los trenes que pasan por ella: Cercanías, Media Distancia y alta velocidad (Renfe, Iryo, Ouigo…).
                        </p>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Ruta para «Generar 1 Tren»</label>
                        <RoutePicker
                          routes={routes}
                          stationName={stations.find((s) => s.id === selectedTrainStationId)?.name}
                          value={genRouteCode}
                          onChange={setGenRouteCode}
                        />
                      </div>
                      <button
                        onClick={guarded("genOne", handleGenerateRandomTrain)}
                        disabled={busyAction !== null}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 gap-2 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Zap size={16} aria-hidden="true" /> Generar 1 Tren
                      </button>
                      <button
                        onClick={guarded("genBoard", handleGenerateBoard)}
                        disabled={busyAction !== null}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 gap-2 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <LayoutList size={16} aria-hidden="true" /> Panel Completo (8)
                      </button>
                      <button
                        onClick={guarded("genPerDisplay", handleGenerateOnePerDisplay)}
                        disabled={busyAction !== null}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 gap-2 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <MonitorSmartphone size={16} aria-hidden="true" /> 1 Tren por Display
                      </button>
                      <button
                        onClick={guarded("clearTrains", handleClearTrains)}
                        disabled={busyAction !== null}
                        className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 gap-2 sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Trash2 size={16} aria-hidden="true" /> Limpiar Todo
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-4 bg-white">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Generación Automática</h3>
                    <div className="space-y-3">
                      <div className="flex items-center gap-4">
                        <label className="flex items-center gap-2 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={autoGen}
                            onChange={(e) => setAutoGen(e.target.checked)}
                            className="w-4 h-4 rounded accent-blue-900"
                          />
                          <span className="text-slate-900 font-medium">Activar generación automática</span>
                        </label>
                      </div>
                      {autoGen && (
                        <div>
                          <div className="flex justify-between items-center mb-2">
                            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Intervalo (segundos)</label>
                            <span className="text-blue-900 font-semibold">{autoInterval}s</span>
                          </div>
                          <input
                            type="range"
                            min="1"
                            max="30"
                            step="1"
                            className="w-full accent-blue-900"
                            value={autoInterval}
                            onChange={(e) => setAutoInterval(parseInt(e.target.value))}
                          />
                          <p className="text-xs text-slate-500 mt-2">Se generará un nuevo tren cada {autoInterval} segundo{autoInterval !== 1 ? 's' : ''}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-4 bg-white">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Información</h3>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <div className="text-slate-500 text-xs uppercase tracking-wide">Estado</div>
                        <div className="text-slate-900 font-bold mt-1">
                          {autoGen
                            ? <span className="inline-flex items-center gap-2 text-green-700"><span className="h-2 w-2 rounded-full bg-green-600" aria-hidden="true" />Automático</span>
                            : <span className="inline-flex items-center gap-2 text-slate-500"><span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />Manual</span>}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <div className="text-slate-500 text-xs uppercase tracking-wide">Ver Panel</div>
                        <a
                          href={selectedTrainStationId ? `/display/${stations.find((x) => x.id === selectedTrainStationId)?.uuid ?? selectedTrainStationId}` : "/"}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-900 font-bold hover:text-blue-700 transition mt-1 block"
                        >
                          <span className="inline-flex items-center gap-1.5">Abrir display <ExternalLink size={14} aria-hidden="true" /></span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Trains List */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Trenes en Pantalla ({trains.length})</h3>
                    {trains.length === 0 ? (
                      <div className="text-center py-8">
                        <p className="text-slate-500">No hay trenes. Genera uno para empezar.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="border-b border-slate-200">
                            <tr className="text-slate-500 text-xs uppercase tracking-wide">
                              <th className="text-left py-2 px-3">Número</th>
                              <th className="text-left py-2 px-3">Tipo</th>
                              <th className="text-left py-2 px-3">Operador</th>
                              <th className="text-left py-2 px-3">Destino</th>
                              <th className="text-left py-2 px-3">Hora</th>
                              <th className="text-left py-2 px-3">Andén</th>
                              <th className="text-left py-2 px-3">Estado</th>
                              <th className="text-left py-2 px-3">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {trains.map((train, idx) => (
                              <tr key={train.id || idx} className="hover:bg-slate-50 transition">
                                <td className="py-2 px-3 font-mono text-blue-900 font-semibold">{train.number}</td>
                                <td className="py-2 px-3">
                                  <div className="flex items-center gap-2">
                                    {train.type_color && (
                                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: train.type_color }}></div>
                                    )}
                                    <span className="text-slate-900">{train.type_code || "—"}</span>
                                  </div>
                                </td>
                                <td className="py-2 px-3 text-slate-600">{train.operator_name || "—"}</td>
                                <td className="py-2 px-3 text-slate-900 truncate max-w-xs">{train.destination}</td>
                                <td className="py-2 px-3 font-mono text-slate-600">{train.scheduled_time}</td>
                                <td className="py-2 px-3">
                                  <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-semibold">{train.platform && train.platform !== "-" ? train.platform : "—"}</span>
                                </td>
                                <td className="py-2 px-3">
                                  <span className={`px-2 py-1 rounded text-xs font-semibold ${TRAIN_STATUS[train.status]?.className ?? "bg-slate-100 text-slate-700"}`}>
                                    {TRAIN_STATUS[train.status]?.label ?? train.status}
                                  </span>
                                </td>
                                <td className="py-2 px-3 flex gap-2">
                                  <button
                                    onClick={() => handleEditTrain(train)}
                                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTrain(train.id)}
                                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 shadow-sm hover:bg-red-100"
                                  >
                                    Eliminar
                                  </button>
                                </td>
                                </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Routes Tab */}
          {activeTab === "map" && (
            <Suspense fallback={<p className="text-sm text-slate-500">Cargando mapa…</p>}>
              <RouteMapPanel />
            </Suspense>
          )}

          {activeTab === "routes" && (
            <div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <RouteIcon size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Generar Trenes desde Rutas
                </h2>
                <p className="text-sm text-slate-500 mb-6">Selecciona una ruta para generar un tren con sus líneas, operador y estaciones.</p>
                <RoutesPanel />
                <div className="mt-6">
                  <WSLogPanel />
                </div>
              </div>
            </div>
          )}

          {activeTab === "validation" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Validación</p>
                    <h2 className="mt-2 text-xl font-bold text-slate-900">Comprobación de dataset</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                      Revisa errores estructurales, rutas duplicadas y estados vacíos antes de recargar el fichero ferroviario.
                    </p>
                  </div>
                  <button
                    onClick={handleReloadRailRoutes}
                    disabled={routeReloading}
                    className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {routeReloading ? "Recargando..." : "Recargar dataset"}
                  </button>
                </div>
                <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Rutas</div>
                    <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">{routes.length}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Estaciones</div>
                    <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">{stations.length}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Redes</div>
                    <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">{new Set(routes.map((route) => route.network)).size}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Errores</div>
                    <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">{validationSummary.filter((issue) => issue.level === "error").length}</div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-semibold text-slate-900">Problemas detectados</h3>
                <div className="mt-4 space-y-3">
                  {validationSummary.length === 0 ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                      Sin incidencias en el dataset cargado.
                    </div>
                  ) : (
                    validationSummary.map((issue, index) => (
                      <div
                        key={`${issue.title}-${index}`}
                        className={`rounded-lg border p-4 text-sm ${
                          issue.level === "error"
                            ? "border-red-200 bg-red-50 text-red-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        <div className="font-semibold">{issue.title}</div>
                        <div className="mt-1 opacity-90">{issue.detail}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "import" && (
            <div className="space-y-6">
              <LogoImportPanel onImported={refresh} />
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Importación JSON</p>
                <h2 className="mt-2 text-xl font-bold text-slate-900">Carga y validación del dataset</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                  El flujo admite un archivo JSON para revisar el contenido antes de recargar el dataset ferroviario. La
                  recarga final sigue dependiendo del backend.
                </p>
                <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="space-y-3">
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => handleImportJsonFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:bg-white"
                    />
                    <textarea
                      rows={14}
                      readOnly
                      value={importPreview}
                      placeholder="La vista previa del JSON importado aparecerá aquí."
                      className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 font-mono text-xs leading-6 text-slate-700"
                    />
                  </div>
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Fuente</div>
                      <div className="mt-2 break-all font-mono text-sm text-slate-900">{importSourceName}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Resumen</div>
                      <div className="mt-3 space-y-2 text-sm text-slate-600">
                        <div className="flex items-center justify-between gap-3"><span>Rutas</span><strong className="text-slate-900">{importSummary?.routes ?? 0}</strong></div>
                        <div className="flex items-center justify-between gap-3"><span>Estaciones</span><strong className="text-slate-900">{importSummary?.stations ?? 0}</strong></div>
                        <div className="flex items-center justify-between gap-3"><span>Redes</span><strong className="text-slate-900">{importSummary?.networks ?? 0}</strong></div>
                        <div className="flex items-center justify-between gap-3"><span>Operadores</span><strong className="text-slate-900">{importSummary?.operators ?? 0}</strong></div>
                      </div>
                    </div>
                    <button
                      onClick={handleReloadRailRoutes}
                      disabled={routeReloading}
                      className="w-full inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {routeReloading ? "Recargando..." : "Recargar dataset"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Operators Tab */}
          {activeTab === "operators" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <Building2 size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Gestión de Operadores ({operators.length})
                </h2>

                {operators.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-slate-500">No hay operadores definidos.</p>
                  </div>
                ) : (
                  <div className="space-y-3 mb-6">
                    <CatalogFilterBar
                      query={operatorFilter.query}
                      onQuery={(query) => setOperatorFilter({ ...operatorFilter, query })}
                      placeholder="Nombre del operador"
                      selects={[
                        { label: "Logo", value: operatorFilter.logo, onChange: (v) => setOperatorFilter({ ...operatorFilter, logo: v as LogoOrigin | "" }), options: originOptions("Todos") },
                      ]}
                      shown={filteredOperators.length}
                      total={operators.length}
                      onClear={() => setOperatorFilter(EMPTY_OPERATOR_FILTER)}
                    />
                    {filteredOperators.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Ningún operador coincide con los filtros.</p>}
                    {filteredOperators.map((op) => (
                      <div key={op.id} className="border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-4 bg-white">
                        <div className="flex min-w-0 items-center gap-4">
                          <LogoPreview url={op.logo_url} alt={op.name} label="Logo" wide />
                          <span className="truncate text-slate-900 font-semibold">{op.name}</span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setEditingOperator(op)}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                          >
                            Editar
                          </button>
                          <button
                            onClick={async () => {
                              if (!(await confirmDialog({ title: `¿Eliminar el operador "${op.name}"?`, danger: true }))) return;
                              await runAction("deleteOperator", async () => {
                                await api.deleteOperator(op.id);
                                await refresh();
                                showNotification("success", "Operador eliminado", op.name);
                              }, "No se pudo eliminar el operador");
                            }}
                            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border border-slate-200 rounded-lg p-4 bg-white">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">Crear Operador</h3>
                  <input
                    type="text"
                    id="newOpName"
                    aria-label="Nombre del operador"
                    placeholder="Nombre del operador"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 mb-3 focus:border-blue-900 focus:outline-none"
                  />
                  <input
                    type="file"
                    id="newOpLogo"
                    aria-label="Logo del operador"
                    accept="image/*"
                    className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer mb-3"
                  />
                  <button
                    onClick={() => runAction("createOperator", async () => {
                      const name = (document.getElementById("newOpName") as HTMLInputElement)?.value.trim();
                      const logoFile = (document.getElementById("newOpLogo") as HTMLInputElement)?.files?.[0];
                      if (!name) {
                        showNotification("error", "Falta el nombre", "Escribe el nombre del operador.");
                        document.getElementById("newOpName")?.focus();
                        return;
                      }
                      await api.createOperator(name, logoFile || null);
                      (document.getElementById("newOpName") as HTMLInputElement).value = "";
                      (document.getElementById("newOpLogo") as HTMLInputElement).value = "";
                      await refresh();
                      showNotification("success", "Operador creado", name);
                    }, "No se pudo crear el operador")}
                    disabled={busyAction !== null}
                    className="w-full inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                  >
                    {busyAction === "createOperator" ? "Añadiendo…" : "Añadir operador"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Train Types Tab */}
          {activeTab === "types" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <Tags size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Tipos de Tren ({trainTypes.length})
                </h2>

                {trainTypes.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-slate-500">No hay tipos de tren definidos.</p>
                  </div>
                ) : (
                  <div className="space-y-3 mb-6">
                    <CatalogFilterBar
                      query={typeFilter.query}
                      onQuery={(query) => setTypeFilter({ ...typeFilter, query })}
                      placeholder="Código o nombre (p. ej. MA-C4, Rodalies)"
                      selects={[
                        {
                          label: "Red",
                          value: typeFilter.network,
                          onChange: (network) => setTypeFilter({ ...typeFilter, network }),
                          options: [{ value: "", label: "Todas" }, ...typeNetworkOptions.map((n) => ({ value: n, label: n })), { value: "__none__", label: "Sin red en el dataset" }],
                        },
                        { label: "Logo de producto", value: typeFilter.logo, onChange: (v) => setTypeFilter({ ...typeFilter, logo: v as LogoOrigin | "" }), options: originOptions("Todos") },
                        { label: "Icono de línea", value: typeFilter.icon, onChange: (v) => setTypeFilter({ ...typeFilter, icon: v as LogoOrigin | "" }), options: originOptions("Todos") },
                      ]}
                      shown={filteredTypes.length}
                      total={trainTypes.length}
                      onClear={() => setTypeFilter(EMPTY_TYPE_FILTER)}
                    />
                    {filteredTypes.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Ningún tipo coincide con los filtros.</p>}
                    {filteredTypes.map((tt) => (
                      <div key={tt.id} className="border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 bg-white">
                        <div className="flex min-w-0 flex-wrap items-center gap-4">
                          <div className="flex min-w-[12rem] items-center gap-3">
                            <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: tt.color }} title={tt.color}></div>
                            <div className="min-w-0">
                              <div className="text-slate-900 font-bold font-mono">{tt.code}</div>
                              <div className="truncate text-slate-500 text-sm">{tt.name}</div>
                              <div className="truncate text-xs text-slate-400">{networkOfType(tt, routes) || "Sin red en el dataset"}</div>
                            </div>
                          </div>
                          <LogoPreview
                            url={tt.logo_url}
                            alt={`Logo ${tt.code}`}
                            label="Producto"
                            wide
                            actions={<LogoActions url={tt.logo_url} busy={busyAction !== null} onRemove={() => removeTypeLogo(tt, "product")} onRestore={() => restoreTypeLogo(tt, "product")} />}
                          />
                          <LogoPreview
                            url={tt.destination_icon_url}
                            alt={`Icono ${tt.code}`}
                            label="Línea"
                            actions={<LogoActions url={tt.destination_icon_url} busy={busyAction !== null} onRemove={() => removeTypeLogo(tt, "line")} onRestore={() => restoreTypeLogo(tt, "line")} />}
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setEditingType(tt)}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                          >
                            Editar
                          </button>
                          <button
                            onClick={async () => {
                              if (!(await confirmDialog({ title: `¿Eliminar el tipo "${tt.code}"?`, danger: true }))) return;
                              await runAction("deleteType", async () => {
                                await api.deleteTrainType(tt.id);
                                await refresh();
                                showNotification("success", "Tipo eliminado", tt.code);
                              }, "No se pudo eliminar el tipo");
                            }}
                            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border border-slate-200 rounded-lg p-4 bg-white">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">Crear Tipo de Tren</h3>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <input
                      type="text"
                      id="newTypeCode"
                    aria-label="Código del tipo"
                      placeholder="Código (ej: C-1)"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    />
                    <input
                      type="text"
                      id="newTypeName"
                    aria-label="Nombre del tipo"
                      placeholder="Nombre (ej: Rodalia C-1)"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <input
                      type="color"
                      id="newTypeColor"
                    aria-label="Color del tipo"
                      defaultValue="#3E8DCA"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 h-10 cursor-pointer"
                    />
                    <input
                      type="file"
                      id="newTypeLogo"
                    aria-label="Logo del tipo"
                      accept="image/*"
                      className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Icono para Destino</label>
                    <input
                      type="file"
                      id="newTypeDestinationIcon"
                    aria-label="Icono de destino del tipo"
                      accept="image/*"
                      className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                    />
                  </div>
                  <button
                    onClick={() => runAction("createType", async () => {
                      const code = (document.getElementById("newTypeCode") as HTMLInputElement)?.value.trim();
                      const name = (document.getElementById("newTypeName") as HTMLInputElement)?.value.trim();
                      const color = (document.getElementById("newTypeColor") as HTMLInputElement)?.value;
                      const logoFile = (document.getElementById("newTypeLogo") as HTMLInputElement)?.files?.[0];
                      const iconFile = (document.getElementById("newTypeDestinationIcon") as HTMLInputElement)?.files?.[0];
                      if (!code || !name) {
                        showNotification("error", "Faltan datos", "El código y el nombre del tipo son obligatorios.");
                        document.getElementById(code ? "newTypeName" : "newTypeCode")?.focus();
                        return;
                      }
                      {
                        await api.createTrainType(code, name, color, logoFile || null, iconFile || null);
                        (document.getElementById("newTypeCode") as HTMLInputElement).value = "";
                        (document.getElementById("newTypeName") as HTMLInputElement).value = "";
                        (document.getElementById("newTypeColor") as HTMLInputElement).value = "#3E8DCA";
                        (document.getElementById("newTypeLogo") as HTMLInputElement).value = "";
                        (document.getElementById("newTypeDestinationIcon") as HTMLInputElement).value = "";
                        await refresh();
                        showNotification("success", "Tipo creado", code);
                      }
                    }, "No se pudo crear el tipo")}
                    disabled={busyAction !== null}
                    className="w-full inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                  >
                    {busyAction === "createType" ? "Añadiendo…" : "Añadir tipo"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Users Tab */}
          {activeTab === "users" && <UsersPanel />}
          {activeTab === "organizations" && <OrganizationsPanel />}
          {activeTab === "members" && <MembersPanel />}

          {/* Styles Tab */}
          {activeTab === "styles" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Palette size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Personalización Visual
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[
                  { key: "bgColor", label: "Fondo Principal", default: "#050a14" },
                  { key: "headerBgColor", label: "Fondo Encabezado", default: "#BFEFD5" },
                  { key: "headerTextColor", label: "Texto Encabezado", default: "#f5f3ec" },
                  { key: "rowBgColor", label: "Fila Par", default: "#1A3254" },
                  { key: "altBgColor", label: "Fila Impar", default: "#102341" },
                ].map(({ key, label, default: def }) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      {label}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        className="w-12 h-10 rounded-lg cursor-pointer border border-slate-200"
                        value={(config as any)[key] || def}
                        onChange={(e) => setConfig({ ...config, [key]: e.target.value })}
                      />
                      <div className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 text-sm font-mono bg-white">
                        {(config as any)[key] || def}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Tamaño Destino (px)
                </label>
                <input
                  type="number"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  min="20"
                  max="100"
                  value={parseInt(config.destinationFontSize || "48")}
                  onChange={(e) => setConfig({ ...config, destinationFontSize: e.target.value })}
                />
              </div>
              <button
                onClick={handleSaveStyles}
                className="w-full inline-flex items-center justify-center rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
              >
                Guardar estilos
              </button>
            </div>
          )}

          {/* Places Tab */}
          {activeTab === "places" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <MapPin size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Destinos ({places.length})
              </h2>
              <div className="flex flex-wrap gap-2 mb-4 p-4 bg-slate-50 border border-slate-200 rounded-lg min-h-12">
                {places.length === 0 ? (
                  <span className="text-slate-500 text-sm">Sin destinos. Añade uno nuevo.</span>
                ) : (
                  places.map((p) => (
                    <div key={p.id} className="inline-flex items-center gap-2 bg-slate-200 rounded-full px-3 py-1 text-sm text-slate-800">
                      {p.name}
                      <button
                        onClick={() => handleDeletePlace(p.id)}
                        className="rounded-full p-0.5 text-red-600 hover:bg-red-100 hover:text-red-800 transition leading-none"
                        aria-label={`Eliminar ${p.name}`}
                        title="Eliminar"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  placeholder="Nombre del nuevo destino..."
                  value={newPlace}
                  onChange={(e) => setNewPlace(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleAddPlace()}
                />
                <button
                  onClick={handleAddPlace}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                >
                  + Agregar
                </button>
              </div>
            </div>
          )}

          {/* Locutions Tab */}
          {activeTab === "locutions" && (
            <div className="space-y-6">
              {/* Templates */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <FileText size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Plantillas
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Plantilla Salidas
                    </label>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 font-mono focus:border-blue-900 focus:outline-none resize-y"
                      value={departureTmpl}
                      onChange={(e) => setDepartureTmpl(e.target.value)}
                    />
                    <p className="text-xs text-slate-500 mt-1">Variables: {"{service}"} (p. ej. «AVE Renfe») {"{number}"} {"{type_name}"} {"{operator}"} {"{destination}"} {"{platform}"} {"{sector}"}</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Plantilla Llegadas
                    </label>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 font-mono focus:border-blue-900 focus:outline-none resize-y"
                      value={arrivalTmpl}
                      onChange={(e) => setArrivalTmpl(e.target.value)}
                    />
                    <p className="text-xs text-slate-500 mt-1">Variables: {"{service}"} (p. ej. «AVE Renfe») {"{number}"} {"{type_name}"} {"{operator}"} {"{origin}"} {"{platform}"} {"{sector}"}</p>
                  </div>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await api.setConfig({
                        announce_departure: departureTmpl,
                        announce_arrival: arrivalTmpl,
                        announce_presets: JSON.stringify(presets),
                      });
                      showNotification("success", "Guardado", "Plantillas actualizadas");
                    } catch (err: any) {
                      showNotification("error", "Error", err.message);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                >
                  Guardar plantillas
                </button>
              </div>

              {/* Presets */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Pin size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Locuciones Predefinidas ({presets.length})
                </h3>
                <div className="space-y-2 mb-4 max-h-64 overflow-y-auto">
                  {presets.length === 0 ? (
                    <p className="text-slate-500 text-sm">Sin locuciones. Crea una nueva.</p>
                  ) : (
                    presets.map((p) => (
                      <div key={p.id} className="flex items-start gap-3 bg-white border border-slate-200 rounded-lg p-3">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm text-slate-900">{p.label}</div>
                          <div className="text-slate-500 text-sm truncate">{p.text}</div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => testSpeak(p.text)}
                            className="rounded-md p-1 text-blue-900 hover:bg-blue-50 hover:text-blue-700 transition"
                            aria-label="Escuchar locución"
                            title="Escuchar"
                          >
                            <Volume2 size={16} aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => setPresets(presets.filter((x) => x.id !== p.id))}
                            className="rounded-md p-1 text-red-600 hover:bg-red-50 hover:text-red-800 transition"
                            aria-label="Eliminar locución"
                            title="Eliminar"
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    placeholder="Etiqueta"
                    value={newPreset.label}
                    onChange={(e) => setNewPreset({ ...newPreset, label: e.target.value })}
                  />
                  <input
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    placeholder="Texto"
                    value={newPreset.text}
                    onChange={(e) => setNewPreset({ ...newPreset, text: e.target.value })}
                  />
                  <button
                    onClick={() => {
                      if (!newPreset.label.trim() || !newPreset.text.trim()) return;
                      const id = newPreset.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
                      setPresets([...presets, { id, label: newPreset.label, text: newPreset.text }]);
                      setNewPreset({ label: "", text: "" });
                    }}
                    className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Voice Tab */}
          {activeTab === "voice" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <Mic size={18} className="shrink-0 text-slate-400" aria-hidden="true" /> Configuración de Voz
                  </h2>
                  <p className="text-sm text-slate-500">
                    Define una voz y una plantilla por idioma. Si un idioma no tiene override, se usa el texto global como fallback.
                  </p>
                </div>
                <div className="min-w-[220px]">
                  {speaking && (
                    <button
                      type="button"
                      onClick={cancelSpeak}
                      className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
                    >
                      <X size={16} aria-hidden="true" /> Detener la voz
                    </button>
                  )}
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Idioma de prueba</label>
                  <select
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={voicePreviewLanguage}
                    onChange={(e) => setVoicePreviewLanguage(e.target.value as Language)}
                  >
                    {LANGUAGE_KEYS.map((language) => (
                      <option key={language} value={language}>{LANGUAGES[language]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-xl p-4 lg:col-span-1 bg-white">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Voz global de respaldo</label>
                  <select
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={config.tts_voice || ""}
                    onChange={(e) => setConfig({ ...config, tts_voice: e.target.value })}
                  >
                    <option value="">Voz por defecto</option>
                    <VoiceOptions voices={voices} selected={config.tts_voice || ""} />
                  </select>
                  <div className="space-y-4 mt-5">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Velocidad</label>
                        <span className="text-blue-900 font-semibold text-sm">{config.tts_rate || "0.95"}</span>
                      </div>
                      <input
                        type="range"
                        min="0.3"
                        max="2"
                        step="0.05"
                        className="w-full accent-blue-900"
                        value={config.tts_rate || "0.95"}
                        onChange={(e) => setConfig({ ...config, tts_rate: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Tono</label>
                        <span className="text-blue-900 font-semibold text-sm">{config.tts_pitch || "1"}</span>
                      </div>
                      <input
                        type="range"
                        min="0.3"
                        max="2"
                        step="0.1"
                        className="w-full accent-blue-900"
                        value={config.tts_pitch || "1"}
                        onChange={(e) => setConfig({ ...config, tts_pitch: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Volumen</label>
                        <span className="text-blue-900 font-semibold text-sm">{config.tts_volume || "1"}</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        className="w-full accent-blue-900"
                        value={config.tts_volume || "1"}
                        onChange={(e) => setConfig({ ...config, tts_volume: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-2 space-y-4">
                  <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <legend className="px-1 text-sm font-semibold text-slate-800">Datos de prueba para las plantillas</legend>
                    <p className="mb-3 text-xs text-slate-500">
                      Rellenan las variables al probar: {"{service}"} = tipo + operador, {"{number}"}, {"{origin}"}, {"{destination}"}, {"{platform}"}, {"{sector}"}, {"{stops}"}, {"{delay}"}, {"{time}"}.
                      Escribe {"{?lo_que_sea}"} (p. ej. {"{?motivo}"}) para que la megafonía lo pregunte al anunciar; también pregunta {"{delay}"} y {"{time}"} si el tren no los tiene.
                    </p>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {([
                        ["type_name", "Tipo ({type_name})"],
                        ["operator_name", "Operador ({operator})"],
                        ["number", "Número ({number})"],
                        ["platform", "Vía ({platform})"],
                        ["origin", "Origen ({origin})"],
                        ["destination", "Destino ({destination})"],
                        ["sector", "Sector ({sector})"],
                        ["scheduled_time", "Hora programada"],
                        ["expected_time", "Hora estimada ({delay} = diferencia)"],
                        ["stops", "Paradas ({stops}), separadas por comas"],
                      ] as const).map(([key, label]) => (
                        <label key={key} className={`flex flex-col gap-1 text-xs font-semibold text-slate-600 ${key === "stops" ? "col-span-2 md:col-span-4" : ""}`}>
                          {label}
                          <input
                            value={voiceSample[key]}
                            onChange={(e) => setVoiceSample((prev) => ({ ...prev, [key]: e.target.value }))}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-900 focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {LANGUAGE_KEYS.map((language) => {
                    const label = LANGUAGES[language];
                    const currentTemplates = templateMap[language] || buildTemplateDefaults(language);
                    const currentVoice = ttsVoiceMap[language] ?? "";
                    return (
                      <div
                        key={language}
                        className={`rounded-xl border p-4 ${
                          voicePreviewLanguage === language
                            ? "border-blue-200 bg-blue-50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">{label}</h3>
                            <p className="text-xs text-slate-500">{language.toUpperCase()}</p>
                          </div>
                          <button
                            onClick={() => testSpeak(TEST_TEXTS[language] || TEST_TEXTS.es, language)}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                          >
                            Probar
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Voz</label>
                            <select
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                              value={currentVoice}
                              onChange={(e) => setTtsVoiceMap((prev) => ({ ...prev, [language]: e.target.value }))}
                            >
                              <option value="">Usar voz global (o la local del idioma)</option>
                              <VoiceOptions voices={voices} language={language} selected={currentVoice} />
                            </select>
                          </div>
                          <div className="text-xs text-slate-500 md:self-end">
                            La voz seleccionada se aplicará automáticamente a los anuncios en este idioma.
                          </div>
                          {ANNOUNCEMENT_GROUPS.map((group, gi) => (
                          <details key={group.label} open={gi === 0} className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/60">
                            <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-slate-800">
                              Plantillas · {group.label} <span className="font-normal text-slate-500">({group.types.length})</span>
                            </summary>
                            <div className="grid gap-3 p-3 pt-0">
                          {group.types.map((type) => {
                            const rendered = renderTemplate(currentTemplates[type] || defaultTemplate(type, language), sampleTrain, language);
                            return (
                              <div key={type} className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="mb-2 flex items-center justify-between gap-3">
                                  <label htmlFor={`tpl-${language}-${type}`} className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                    {ANNOUNCEMENT_TYPE_LABELS[type]}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => testSpeak(rendered, language)}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                                  >
                                    <Volume2 size={14} aria-hidden="true" /> Probar
                                  </button>
                                </div>
                                <textarea
                                  id={`tpl-${language}-${type}`}
                                  rows={2}
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 font-mono focus:border-blue-900 focus:outline-none resize-y"
                                  value={currentTemplates[type] || ""}
                                  onChange={(e) =>
                                    setTemplateMap((prev) => ({
                                      ...prev,
                                      [language]: { ...(prev[language] || buildTemplateDefaults(language)), [type]: e.target.value },
                                    }))
                                  }
                                />
                                <p className="mt-1 text-xs text-slate-500 break-words">{rendered}</p>
                              </div>
                            );
                          })}
                            </div>
                          </details>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={saveVoiceConfiguration}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                >
                  Guardar voces y plantillas
                </button>
                <button
                  onClick={openAnnouncementModal}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <Volume2 size={16} aria-hidden="true" /> Megafonía
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Announcement Modal */}
      {announcementModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="modal-megafonia-title" className="w-full max-w-5xl max-h-[92vh] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
              <div>
                <h3 id="modal-megafonia-title" className="text-lg font-bold text-slate-900">Megafonía</h3>
                <p className="text-xs text-slate-500">Selecciona idioma y aviso. Puedes editar el texto antes de reproducirlo.</p>
              </div>
              <button
                onClick={() => setAnnouncementModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-600 flex items-center justify-center"
                aria-label="Cerrar"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Idioma</label>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_KEYS.map((language) => (
                    <button
                      key={language}
                      onClick={() => selectAnnouncementLanguage(language)}
                      className={`rounded-lg px-4 py-2 text-sm font-medium transition border ${announcementModalLanguage === language
                        ? "border-blue-200 bg-blue-50 text-blue-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                    >
                      {LANGUAGES[language]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Tipo de aviso</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ANNOUNCEMENT_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.key}
                      onClick={() => selectAnnouncementScenario(scenario.key)}
                      className={`rounded-xl border px-4 py-3 text-left transition ${announcementModalScenario === scenario.key
                        ? "border-blue-200 bg-blue-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{scenario.label[announcementModalLanguage]}</div>
                      <div className="mt-1 text-xs leading-5 text-slate-500 max-h-10 overflow-hidden">{scenario.build(announcementModalLanguage)}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Texto editable</label>
                <textarea
                  rows={8}
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 font-mono text-sm leading-6 text-slate-900 focus:border-blue-900 focus:outline-none resize-y"
                  value={announcementModalText}
                  onChange={(e) => setAnnouncementModalText(e.target.value)}
                  placeholder="El texto del anuncio aparecerá aquí..."
                />
                <p className="mt-2 text-xs text-slate-400">
                  Puedes editar el texto antes de reproducirlo. La voz se selecciona según el idioma activo.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                Voz activa: <span className="text-slate-900 font-semibold">{LANGUAGES[announcementModalLanguage]}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setAnnouncementModalText(buildAnnouncementText(announcementModalLanguage, announcementModalScenario))}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Restablecer texto
                </button>
                <button
                  onClick={speakAnnouncementModal}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                >
                  <Volume2 size={16} aria-hidden="true" /> Reproducir
                </button>
                <button
                  onClick={() => setAnnouncementModalOpen(false)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notification Toast */}
      {modal && (
        <div className="fixed bottom-6 right-6 animate-slideUp z-[70]" role={modal.type === "error" ? "alert" : "status"} aria-live={modal.type === "error" ? "assertive" : "polite"}>
          <div
            className={`px-5 py-3 rounded-lg shadow-lg border flex items-start gap-3 max-w-sm text-sm ${
              modal.type === "success"
                ? "bg-green-50 border-green-200 text-green-800"
                : modal.type === "error"
                  ? "bg-red-50 border-red-200 text-red-800"
                  : "bg-blue-50 border-blue-200 text-blue-800"
            }`}
          >
            <div className="shrink-0 mt-0.5" aria-hidden="true">
              {modal.type === "success" ? <CheckCircle2 size={18} /> : modal.type === "error" ? <XCircle size={18} /> : <Info size={18} />}
            </div>
            <div>
              <div className="font-semibold">{modal.title}</div>
              <div className="mt-0.5 opacity-80">{modal.message}</div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Train Modal */}
      {editingTrain && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="modal-train-title" className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-5xl w-full">
            <div id="modal-train-title" className="bg-blue-900 px-5 py-4 text-white font-bold text-lg rounded-t-xl">
              {editingTrain.id && editingTrain.id > 0 ? "Editar tren" : "Nuevo tren"}
            </div>
            <div className="p-6 space-y-4 max-h-[80dvh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">N.º de Tren</label>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={editFormData.number || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, number: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Destino</label>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={editFormData.destination || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, destination: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Tipo de Tren</label>
                  <select
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={editFormData.train_type_id ?? ""}
                    onChange={(e) => setEditFormData({ ...editFormData, train_type_id: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">— Sin tipo —</option>
                    {[...trainTypes].sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true })).map((tt) => (
                      <option key={tt.id} value={tt.id}>{tt.code} · {tt.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Operador</label>
                  <select
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                    value={editFormData.operator_id ?? ""}
                    onChange={(e) => setEditFormData({ ...editFormData, operator_id: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">— Sin operador —</option>
                    {operators.map((op) => (
                      <option key={op.id} value={op.id}>{op.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Hora Programada</label>
                <input
                  type="time"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editFormData.scheduled_time || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, scheduled_time: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Andén</label>
                <select
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editFormData.platform && editFormData.platform !== "-" ? editFormData.platform : ""}
                  onChange={(e) => setEditFormData({ ...editFormData, platform: e.target.value, ...(!e.target.value || e.target.value.toUpperCase() === "BUS" ? { sector: "" } : {}) })}
                >
                  {editingPlatformOptions.map((platform) => (
                    <option key={platform || "empty"} value={platform}>
                      {platformLabel(platform)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Sector</label>
                <select
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={editFormData.sector && editFormData.sector !== "-" ? editFormData.sector : ""}
                  onChange={(e) => setEditFormData({ ...editFormData, sector: e.target.value })}
                  disabled={!editFormData.platform || editFormData.platform === "-" || String(editFormData.platform).toUpperCase() === "BUS"}
                  title="El sector necesita una vía"
                >
                  {editingSectorOptions.map((sector) => (
                    <option key={sector || "empty"} value={sector}>
                      {sector ? `Sector ${sector}` : "— Sin sector —"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Estado</label>
                <select
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editFormData.status || "Scheduled"}
                  onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as Train["status"] })}
                >
                  <option value="Scheduled">Programado</option>
                  <option value="NextDeparture">Próxima salida</option>
                  <option value="ImminentDeparture">Salida inmediata</option>
                  <option value="Arriving">Entrando en vía</option>
                  <option value="Boarding">Embarque</option>
                  <option value="Departed">Salido</option>
                  <option value="Delayed">Retrasado</option>
                  <option value="Cancelled">Cancelado</option>
                  <option value="Arrived">Llegado</option>
                </select>
              </div>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Observaciones</label>
                <textarea
                  rows={5}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none resize-y"
                  placeholder="Ej: circula con retraso por obras en la vía"
                  value={editFormData.observations || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, observations: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Paradas intermedias</label>
                <textarea
                  rows={5}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none resize-y"
                  placeholder="Una parada por línea. Usa ';' para separar en la misma línea."
                  value={editStopsText}
                  onChange={(e) => setEditStopsText(e.target.value)}
                />
              </div>
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={guarded("saveTrain", handleSaveEditedTrain)}
                  disabled={busyAction !== null}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Guardar
                </button>
                <button
                  onClick={() => setEditingTrain(null)}
                  className="flex-1 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Operator Modal */}
      {editingOperator && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="modal-operator-title" className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full">
            <div id="modal-operator-title" className="bg-blue-900 px-5 py-4 text-white font-bold text-lg rounded-t-xl">Editar operador</div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Nombre</label>
                <input
                  type="text"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editingOperator.name || ""}
                  onChange={(e) => setEditingOperator({ ...editingOperator, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Logo</label>
                {editingOperator.logo_url && (
                  <div className="mb-2">
                    <img src={fileUrl(editingOperator.logo_url)!} alt="Logo" className="h-12 w-auto max-w-[10rem] rounded object-contain" onError={(e) => handleImgError(e, editingOperator.name)} />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                  onChange={(e) => setOperatorLogo(e.target.files?.[0] || null)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Audio de preaviso</label>
                <p className="mb-2 text-xs text-slate-500">Suena antes de las locuciones de este operador (OGG, Opus o MP3).</p>
                {editingOperator.pre_announce_ogg && (
                  <div className="mb-2 flex items-center gap-2">
                    <audio src={fileUrl(editingOperator.pre_announce_ogg)!} controls className="h-8 min-w-0 flex-1" />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirmDialog({ title: "¿Quitar el audio de preaviso?", confirmLabel: "Quitar", danger: true }))) return;
                        try {
                          await api.deleteOperatorPre(editingOperator.id);
                          setEditingOperator({ ...editingOperator, pre_announce_ogg: null });
                          await refreshLive();
                          showNotification("success", "Preaviso eliminado", "");
                        } catch (err: any) {
                          showNotification("error", "Error", err.message || "No se pudo quitar el preaviso");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                    >
                      <Trash2 size={14} aria-hidden="true" /> Quitar
                    </button>
                  </div>
                )}
                <input
                  type="file"
                  accept="audio/ogg,audio/opus,audio/mpeg,.ogg,.opus,.mp3"
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                  onChange={(e) => setOperatorPre(e.target.files?.[0] || null)}
                />
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={() => runAction("saveOperator", async () => {
                    if (!editingOperator.name?.trim()) {
                      showNotification("error", "Falta el nombre", "El operador necesita un nombre.");
                      return;
                    }
                    if (operatorPre) await api.uploadOperatorPre(editingOperator.id, operatorPre);
                    await api.updateOperator(editingOperator.id, editingOperator.name.trim(), operatorLogo || undefined);
                    setEditingOperator(null);
                    setOperatorLogo(null);
                    setOperatorPre(null);
                    await refresh();
                    showNotification("success", "Operador actualizado", "");
                  }, "No se pudo guardar el operador")}
                  disabled={busyAction !== null}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                >
                  Guardar
                </button>
                <button
                  onClick={() => {
                    setEditingOperator(null);
                    setOperatorLogo(null);
                    setOperatorPre(null);
                  }}
                  className="flex-1 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Train Type Modal */}
      {editingType && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="modal-type-title" className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full">
            <div id="modal-type-title" className="bg-blue-900 px-5 py-4 text-white font-bold text-lg rounded-t-xl">Editar tipo</div>
            <div className="p-6 space-y-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_6rem]">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Código</label>
                <input
                  type="text"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editingType.code || ""}
                  onChange={(e) => setEditingType({ ...editingType, code: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Nombre</label>
                <input
                  type="text"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  value={editingType.name || ""}
                  onChange={(e) => setEditingType({ ...editingType, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Color</label>
                <input
                  type="color"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 h-10 cursor-pointer"
                  value={editingType.color || "#3E8DCA"}
                  onChange={(e) => setEditingType({ ...editingType, color: e.target.value })}
                />
              </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Logo</label>
                {editingType.logo_url && (
                  <div className="mb-2">
                    <img src={fileUrl(editingType.logo_url)!} alt="Logo" className="w-12 h-12 object-contain" onError={(e) => handleImgError(e, editingType.name)} />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                  onChange={(e) => setTypeLogo(e.target.files?.[0] || null)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Icono para Destino</label>
                {editingType.destination_icon_url && (
                  <div className="mb-2">
                    <img src={fileUrl(editingType.destination_icon_url)!} alt="Destination Icon" className="w-12 h-12 object-contain" onError={(e) => handleImgError(e, editingType.name)} />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                  onChange={(e) => setTypeDestinationIcon(e.target.files?.[0] || null)}
                />
              </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Audio de preaviso</label>
                <p className="mb-2 text-xs text-slate-500">Suena antes de las locuciones de este tipo de tren (OGG, Opus o MP3).</p>
                {editingType.pre_announce_ogg && (
                  <div className="mb-2 flex items-center gap-2">
                    <audio src={fileUrl(editingType.pre_announce_ogg)!} controls className="h-8 min-w-0 flex-1" />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirmDialog({ title: "¿Quitar el audio de preaviso?", confirmLabel: "Quitar", danger: true }))) return;
                        try {
                          await api.deleteTrainTypePre(editingType.id);
                          setEditingType({ ...editingType, pre_announce_ogg: null });
                          await refreshLive();
                          showNotification("success", "Preaviso eliminado", "");
                        } catch (err: any) {
                          showNotification("error", "Error", err.message || "No se pudo quitar el preaviso");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                    >
                      <Trash2 size={14} aria-hidden="true" /> Quitar
                    </button>
                  </div>
                )}
                <input
                  type="file"
                  accept="audio/ogg,audio/opus,audio/mpeg,.ogg,.opus,.mp3"
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                  onChange={(e) => setTypePre(e.target.files?.[0] || null)}
                />
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={() => runAction("saveType", async () => {
                    if (!editingType.code?.trim() || !editingType.name?.trim()) {
                      showNotification("error", "Faltan datos", "El código y el nombre del tipo son obligatorios.");
                      return;
                    }
                    if (typePre) await api.uploadTrainTypePre(editingType.id, typePre);
                    await api.updateTrainType(editingType.id, editingType.code, editingType.name, editingType.color, typeLogo || undefined, typeDestinationIcon || undefined);
                    setEditingType(null);
                    setTypePre(null);
                    setTypeLogo(null);
                    setTypeDestinationIcon(null);
                    await refresh();
                    showNotification("success", "Tipo actualizado", "");
                  }, "No se pudo guardar el tipo")}
                  disabled={busyAction !== null}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                >
                  Guardar
                </button>
                <button
                  onClick={() => {
                    setEditingType(null);
                    setTypeLogo(null);
                    setTypeDestinationIcon(null);
                    setTypePre(null);
                  }}
                  className="flex-1 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </AdminShell>
  );
}
