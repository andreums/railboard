import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil, Volume2, X, Monitor, ArrowLeft } from "lucide-react";
import { DISPLAY_STYLE_OPTIONS, usesScreenPlatform } from "../lib/displayStyles";
import { Link, useParams } from "react-router-dom";
import { api, fileUrl, type Config, type DisplaySummary, type Operator, type Train, type TrainType } from "../lib/api";
import { LANGUAGES, type Language } from "../lib/i18n";
import { announceTrain, placeholdersToAsk, stopSpeaking, speak, getVoices, loadVoiceSettings, getVoiceURIForLanguage, renderTemplate, getAnnouncementTemplate, ANNOUNCEMENT_GROUPS, ANNOUNCEMENT_TYPE_LABELS, type AnnouncementType } from "../lib/tts";
import { loadOfflineVoices } from "../lib/offlineVoices";
import VoiceOptions from "../components/admin/VoiceOptions";
import RoutePicker from "../components/admin/RoutePicker";
import { handleImgError } from "../lib/svgPlaceholder";
import { isClockRunning } from "../lib/simClock";
import { buildPlatformOptions, buildSectorOptions, platformLabel } from "../lib/trainOptions";
import { fetchRegions } from "../services/routeApi";
import AdminShell, { adminRootClass, useAdminTheme } from "../components/admin/AdminShell";
import { confirmDialog, noticeDialog, promptDialog } from "../components/admin/dialogs";
import NoticeFields from "../components/admin/NoticeFields";
import RandomAnnounceEditor from "../components/admin/RandomAnnounceEditor";

const defaultConfig = (stationName = ""): Config => ({
  station_name: stationName,
  mode: "departures",
  displayMode: "multiple",
  language: "es",
  languages: ["es"],
  footerText: "",
  platformMin: "1",
  platformMax: "8",
  platformAllowEmpty: true,
  sectorMin: "A",
  sectorMax: "D",
  sectorAllowEmpty: true,
  routeRegion: "",
  bgColor: "#050a14",
  headerBgColor: "#BFEFD5",
  headerTextColor: "#102341",
  rowBgColor: "#1A3254",
  altBgColor: "#102341",
  clockMode: "real",
  clockFakeTime: "12:00:00",
  clockFakeStepSeconds: "1",
  showDestinationIcon: true,
});

const formatPlatform = (train: Train) => {
  const sector = train.sector && train.sector !== "-" ? train.sector : "";
  const platform = train.platform && train.platform !== "-" ? train.platform : "";
  if (!platform && !sector) return "—";
  if (!platform) return `Sector ${sector}`;
  if (!sector) return platform;
  return /^\d+$/.test(platform) && /^\d+$/.test(sector)
    ? `${platform}-${sector}`
    : `${platform}${sector}`;
};

export default function DisplayConfigPage() {
  const { stationId } = useParams<{ stationId?: string }>();
  const { dark, toggle: toggleTheme } = useAdminTheme();
  const [activeTab, setActiveTab] = useState<"config" | "platforms" | "style" | "trains" | "types">("config");
  const [displays, setDisplays] = useState<DisplaySummary[]>([]);
  const [globalConfig, setGlobalConfig] = useState<Config | null>(null);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [trainTypes, setTrainTypes] = useState<TrainType[]>([]);
  const [routeRegions, setRouteRegions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [localConfig, setLocalConfig] = useState<Config | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [announcingId, setAnnouncingId] = useState<number | null>(null);
  const [editingTrain, setEditingTrain] = useState<Partial<Train> | null>(null);
  const [trainSaving, setTrainSaving] = useState(false);
  const [editingStopsText, setEditingStopsText] = useState("");
  const [stationNameDraft, setStationNameDraft] = useState("");
  const [trainIconMode, setTrainIconMode] = useState<"none" | "operator" | "type" | "destination" | "custom">("destination");

  /** Carga completa. `quiet` evita el spinner de pantalla completa. */
  const load = async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      setError(null);
      const [data, global, op, tt, regions] = await Promise.all([
        api.listDisplays(),
        api.getConfig(),
        api.listOperators(),
        api.listTrainTypes(),
        fetchRegions(),
      ]);
      setDisplays(data || []);
      setGlobalConfig(global);
      setOperators(op || []);
      setTrainTypes(tt || []);
      setRouteRegions(regions || []);
      const currentId = Number(stationId);
      const current = data.find((item) => item.station.id === currentId) || data[0] || null;
      setLocalConfig(current ? { ...defaultConfig(current.station.short || current.station.name), ...current.config } : defaultConfig());
    } catch (err: any) {
      setError(err?.message || "No se pudieron cargar los displays");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [stationId]);

  // Voces del navegador y sin conexión del servidor (Piper), para elegir una por idioma.
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const refreshVoices = () => setVoices(getVoices());
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;
    void loadOfflineVoices().then(refreshVoices);
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    if (!editingTrain) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !trainSaving) setEditingTrain(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editingTrain, trainSaving]);

  /** Solo refresca los trenes de los displays: no toca la configuración en edición. */
  const reloadTrains = async () => {
    const data = await api.listDisplays();
    setDisplays(data || []);
  };

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 3500);
  };

  const displayMode = globalConfig?.displayMode || "multiple";
  const current = useMemo(() => {
    const currentId = Number(stationId);
    if (displayMode === "single") {
      return displays.find((item) => item.station.id === currentId) || displays[0] || null;
    }
    return displays.find((item) => item.station.id === currentId) || null;
  }, [displays, stationId, displayMode]);

  const displayedStation = current?.station || null;
  const displayedConfig = localConfig || current?.config || null;
  const displayName = stationNameDraft.trim() || displayedConfig?.station_name?.trim() || displayedStation?.short || displayedStation?.name || "—";
  const displayedLanguages = useMemo(() => {
    const langs = displayedConfig?.languages?.length
      ? displayedConfig.languages
      : [(displayedConfig?.language as Language) ?? "es"];
    return Array.from(new Set(langs.map((language) => language as Language))).filter(Boolean);
  }, [displayedConfig]);
  const displayPlatformOptions = buildPlatformOptions(displayedConfig, []);
  const displaySectorOptions = buildSectorOptions(displayedConfig, []);
  const trains = current?.trains || [];

  useEffect(() => {
    setStationNameDraft(displayedConfig?.station_name || displayedStation?.short || displayedStation?.name || "");
  }, [displayedStation?.id, displayedStation?.name, displayedStation?.short, displayedConfig?.station_name]);

  const update = (patch: Partial<Config>) => {
    setLocalConfig((prev) => ({
      ...(prev || defaultConfig(displayedStation?.short || displayedStation?.name || "")),
      ...patch,
    }));
  };

  // Jingles / audios de pre-anuncio: se suben y borran al momento (no esperan a «Guardar»).
  const [jingleBusy, setJingleBusy] = useState<string | null>(null);
  const changeJingle = async (slot: "train" | "incident" | "general", file: File | null) => {
    if (!displayedStation) return;
    try {
      setJingleBusy(slot);
      setError(null);
      const next = file
        ? await api.uploadDisplayJingle(displayedStation.id, slot, file)
        : await api.deleteDisplayJingle(displayedStation.id, slot);
      update({ jingles: next.jingles || {} });
      flash(file ? "Jingle guardado" : "Jingle eliminado");
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar el jingle");
    } finally {
      setJingleBusy(null);
    }
  };

  const setDisplayLanguages = (languages: Language[]) => {
    const next = (languages.length ? Array.from(new Set(languages)) : ["es"]) as Language[];
    update({ languages: next, language: next[0] });
  };

  const toggleDisplayLanguage = (language: Language, checked: boolean) => {
    const next = checked
      ? Array.from(new Set([...displayedLanguages, language]))
      : displayedLanguages.filter((item) => item !== language);
    setDisplayLanguages(next.length ? next : [language]);
  };

  const save = async () => {
    if (!displayedStation || !localConfig) return;
    try {
      setSaving(true);
      const nextName = stationNameDraft.trim() || displayedStation.short || displayedStation.name;
      if (nextName !== displayedStation.name || nextName !== displayedStation.short) {
        await api.updateStation(displayedStation.id, {
          name: nextName,
          short: nextName,
        });
      }
      await api.saveStationDisplayConfig(displayedStation.id, {
        ...localConfig,
        station_name: nextName,
      });
      await load(true);
      flash("Configuración guardada");
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar la configuración");
    } finally {
      setSaving(false);
    }
  };

  // Mando del reloj de maqueta: actúa a la vez en todos los displays con reloj ficticio
  // de la organización (con la hora fijada y el avance guardados de este display).
  const controlClock = async (action: "start" | "pause" | "restart") => {
    if (!displayedStation) return;
    try {
      setError(null);
      const out = await api.clockControl(action, { stationId: displayedStation.id });
      setLocalConfig((prev) => (prev ? { ...prev, clockMode: "fake", clockFakeAnchor: out.clockFakeAnchor, clockFakeTime: out.clockFakeTime } : prev));
      const verb = action === "start" ? "en marcha" : action === "pause" ? "parado" : `reiniciado a las ${out.clockFakeTime}, parado`;
      const extra = action === "restart" && out.reactivated ? ` · ${out.reactivated} trenes vuelven a «Programado»` : "";
      flash(`Reloj ${verb} en ${out.displays.length} display${out.displays.length === 1 ? "" : "s"}: ${out.displays.join(", ")}${extra}`);
    } catch (err: any) {
      setError(err?.message || "No se pudo cambiar el reloj");
    }
  };

  const [genRouteCode, setGenRouteCode] = useState("");
  const generateTrain = async () => {
    if (!displayedStation) return;
    try {
      setBusy(true);
      setError(null);
      await api.generateRandomTrain(displayedStation.id, genRouteCode || undefined);
      await reloadTrains();
    } catch (err: any) {
      setError(err?.message || "No se pudo generar el tren");
    } finally {
      setBusy(false);
    }
  };

  const clearTrains = async () => {
    if (!displayedStation) return;
    const ok = await confirmDialog({
      title: `¿Vaciar los trenes de ${displayedStation.short || displayedStation.name}?`,
      message: "Esta acción no se puede deshacer.",
      confirmLabel: "Vaciar",
      danger: true,
    });
    if (!ok) return;
    try {
      setBusy(true);
      setError(null);
      await api.clearTrains(displayedStation.id);
      await reloadTrains();
    } catch (err: any) {
      setError(err?.message || "No se pudieron vaciar los trenes");
    } finally {
      setBusy(false);
    }
  };

  const deleteTrain = async (trainId: number) => {
    if (!(await confirmDialog({ title: "¿Eliminar este tren?", danger: true }))) return;
    try {
      setBusy(true);
      setError(null);
      await api.deleteTrain(trainId);
      await reloadTrains();
    } catch (err: any) {
      setError(err?.message || "No se pudo eliminar el tren");
    } finally {
      setBusy(false);
    }
  };

  const exportTrains = async () => {
    if (!displayedStation) return;
    try {
      setBusy(true);
      await api.exportTrains(displayedStation.id);
    } catch (err: any) {
      setError(err?.message || "No se pudieron exportar los trenes");
    } finally {
      setBusy(false);
    }
  };

  /** Dice la locución en cada idioma elegido, uno detrás de otro. */
  const announceSeq = useRef(0);
  const announceConfig = () => ({ ...(globalConfig || {}), ...(displayedConfig || {}) });
  const runAnnouncement = async (train: any, langs: Language[], type?: AnnouncementType) => {
    if (!displayedConfig) return;
    // Datos que faltan (p. ej. minutos de retraso o {?motivo}): se preguntan una vez para todos los idiomas.
    let answers: Record<string, string> = {};
    if (type) {
      const asks = new Map<string, string>();
      for (const lang of langs) {
        const tpl = getAnnouncementTemplate(announceConfig() as any, type, lang, train);
        for (const a of placeholdersToAsk(tpl, train, lang, type)) asks.set(a.key, a.label);
      }
      if (asks.size) {
        const values = await promptDialog({
          title: `${ANNOUNCEMENT_TYPE_LABELS[type]}: faltan datos`,
          message: "Rellena lo que dirá la locución.",
          confirmLabel: "Anunciar",
          fields: [...asks].map(([name, label]) => ({ name, label, required: true, maxLength: 120 })),
        });
        if (!values) return;
        answers = values;
      }
    }
    const seq = ++announceSeq.current;
    stopSpeaking();
    let first = true;
    for (const lang of langs) {
      if (seq !== announceSeq.current) return; // se ha detenido o empezado otra
      await announceTrain(train, announceConfig(), undefined, lang, type, answers, { playPre: first });
      first = false;
    }
  };
  const stopAnnouncement = () => {
    announceSeq.current++;
    stopSpeaking();
  };
  /** Con varios idiomas configurados, pregunta en cuáles anunciar. */
  const [announcePick, setAnnouncePick] = useState<{ train: any } | null>(null);
  /** Abre el panel de locuciones: un altavoz por idioma y por tipo de anuncio. */
  const requestAnnouncement = (train: any) => setAnnouncePick({ train });

  const announceRow = async (train: Train) => {
    if (!displayedStation || !displayedConfig) return;
    try {
      setAnnouncingId(train.id);
      requestAnnouncement(train);
    } finally {
      window.setTimeout(() => setAnnouncingId((current) => (current === train.id ? null : current)), 1000);
    }
  };

  /** Locución del tren que se está editando, con los datos del formulario (sin guardar). */
  const announceEditing = () => {
    if (!editingTrain || !displayedConfig) return;
    const type = trainTypes.find((t) => t.id === editingTrain.train_type_id);
    const op = operators.find((o) => o.id === editingTrain.operator_id);
    requestAnnouncement(
      {
        ...(editingTrain as any),
        type_name: type?.name ?? (editingTrain as any).type_name,
        type_code: type?.code ?? (editingTrain as any).type_code,
        operator_name: op?.name ?? (editingTrain as any).operator_name,
        type_pre_announce: type?.pre_announce_ogg ?? null,
        operator_pre_announce: op?.pre_announce_ogg ?? null,
        stops: editingStopsText.split(/\n|;/).map((s) => s.trim()).filter(Boolean),
      },
    );
  };

  const openTrainEditor = (train?: Train) => {
    if (!displayedStation) return;
    setEditingTrain(
      train
        ? {
            ...train,
            station_id: displayedStation.id,
            platform: train.platform && train.platform !== "-" ? train.platform : "",
            sector: train.sector && train.sector !== "-" ? train.sector : "",
          }
        : {
            number: "",
            operator_id: null,
            train_type_id: null,
            origin: displayedStation.name,
            destination: "",
            stops: [],
            scheduled_time: "12:00",
            expected_time: "12:00",
            platform: "",
            sector: "",
            observations: "",
            status: "Scheduled",
            station_id: displayedStation.id,
          }
    );
    setEditingStopsText((train?.stops || []).join("\n"));
  };

  const saveTrain = async () => {
    if (!editingTrain || !displayedStation) return;
    if (!String(editingTrain.number ?? "").trim() || !String(editingTrain.destination ?? "").trim()) {
      setError("El número de tren y el destino son obligatorios.");
      return;
    }
    try {
      setError(null);
      setTrainSaving(true);
      const stops = editingStopsText
        .split(/[\r\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        ...editingTrain,
        station_id: displayedStation.id,
        platform: editingTrain.platform && editingTrain.platform !== "-" ? editingTrain.platform : "",
        sector: editingTrain.sector && editingTrain.sector !== "-" ? editingTrain.sector : "",
        stops,
      };
      if (editingTrain.id) await api.updateTrain(editingTrain.id, payload);
      else await api.createTrain(payload);
      setEditingTrain(null);
      setEditingStopsText("");
      await reloadTrains();
      flash(editingTrain.id ? "Tren actualizado" : "Tren añadido");
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar el tren");
    } finally {
      setTrainSaving(false);
    }
  };

  const modalPlatformOptions = editingTrain?.platform && !displayPlatformOptions.includes(editingTrain.platform)
    ? [...displayPlatformOptions, editingTrain.platform]
    : displayPlatformOptions;
  // Sectores ya guardados en el tren que el rango del display ya no incluye: se siguen ofreciendo.
  const savedSectors = String(editingTrain?.sector || "").split(/[,;/\s]+/).filter((x) => x && x !== "-");
  const modalSectorOptions = [...displaySectorOptions, ...savedSectors.filter((x) => !displaySectorOptions.includes(x))];

  if (loading && !displays.length) {
    return (
      <div className={`${adminRootClass(dark)} min-h-screen bg-slate-50 flex items-center justify-center`}>
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-600">Cargando display...</p>
        </div>
      </div>
    );
  }

  if (error && !displays.length) {
    return (
      <AdminShell active="displays" title="Displays" dark={dark} onToggleTheme={toggleTheme}>
        <main className="flex-1 p-4 md:p-6 lg:p-8">
        <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-red-700 font-semibold">{error}</p>
          <button onClick={() => load()} className="mt-4 inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
            Reintentar
          </button>
        </div>
        </main>
      </AdminShell>
    );
  }

  const handleAddDisplay = async () => {
    const nextIndex = displays.length + 1;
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
      setLoading(true);
      await api.createStation({
        name: name.trim() || `Display ${nextIndex}`,
        short: short.trim() || name.trim() || `Display ${nextIndex}`,
        color: "#1A3254",
      });
      await load();
    } catch (err: any) {
      setError(err?.message || "No se pudo crear el display");
    } finally {
      setLoading(false);
    }
  };

  if (displayMode === "multiple" && !displayedStation) {
    return (
      <AdminShell
        active="displays"
        title="Displays"
        subtitle="Modo múltiple activo. Selecciona una estación para configurar su pantalla."
        dark={dark}
        onToggleTheme={toggleTheme}
      >
        <main className="flex-1 p-4 md:p-6 lg:p-8">
        <div className="w-full space-y-6">
          <div className="flex items-center justify-end">
            <div className="flex gap-2">
              <button onClick={handleAddDisplay} className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
                + Añadir display
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displays.map((display) => (
              <Link
                key={display.station.id}
                to={`/admin/displays/${display.station.id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-200 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{display.station.short || display.station.name}</h2>
                    <p className="text-sm text-slate-500">{display.station.name}</p>
                  </div>
                  {display.station.logo_url && (
                    <img src={fileUrl(display.station.logo_url)!} alt={display.station.name} className="w-10 h-10 object-contain" onError={(e) => handleImgError(e, display.station.name)} />
                  )}
                </div>
                <div className="mt-4 text-sm text-slate-600">
                  <div>{display.trains.length} trenes</div>
                  <div className="text-slate-500">Modo: {display.config.mode === "arrivals" ? "Llegadas" : "Salidas"}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
        </main>
      </AdminShell>
    );
  }

  if (!displayedStation) {
    return (
      <AdminShell active="displays" title="Displays" dark={dark} onToggleTheme={toggleTheme}>
        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-slate-600">No hay displays configurados.</p>
            <a href="/admin#displays" className="mt-4 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
              Ir a Displays
            </a>
          </div>
        </main>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      active="displays"
      title={
        <span className="inline-flex items-center gap-2">
          {displayedStation.logo_url && (
            <img src={fileUrl(displayedStation.logo_url)!} alt="" className="h-6 w-auto max-w-[5rem] object-contain" onError={(e) => handleImgError(e, displayedStation.name)} />
          )}
          {displayName}
        </span>
      }
      subtitle={`Configuración de display · ID ${displayedStation.id}`}
      dark={dark}
      onToggleTheme={toggleTheme}
      actions={
        <>
          <Link to="/admin/displays" className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-2 sm:px-3 sm:py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50" aria-label="Lista de displays" title="Lista de displays">
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Displays</span>
          </Link>
          <Link to={`/display/${displayedStation.uuid ?? displayedStation.id}`} target="_blank" className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 p-2 sm:px-3 sm:py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800" aria-label="Ver display" title="Ver display">
            <Monitor size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Ver display</span>
          </Link>
        </>
      }
    >
      <main className="flex-1 p-4 md:p-6 lg:p-8 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2" role="tablist" aria-label="Secciones del display">
            {[
              { id: "config", label: "Configuración" },
              { id: "platforms", label: "Vías y sectores" },
              { id: "style", label: "Estilo y reloj" },
              { id: "trains", label: "Trenes" },
              { id: "types", label: "Tipos de tren" },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? "bg-blue-900 text-white"
                    : "bg-transparent text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="shrink-0 rounded p-0.5 hover:bg-red-100" aria-label="Cerrar aviso">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
            {notice}
          </div>
        )}

        <div>
          {activeTab === "config" && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Configuración del display</h2>
                <p className="text-sm text-slate-500">La configuración se guarda de forma independiente para esta estación.</p>
                <p className="text-xs text-slate-500 mt-1">
                  Modo global: {displayMode === "single" ? "solo un display" : "múltiples displays"}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  to={`/display/${displayedStation.uuid ?? displayedStation.id}`}
                  target="_blank"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                >
                  Ver display
                </Link>
                <button
                  onClick={save}
                  disabled={saving || busy}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Nombre de la estación</label>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={stationNameDraft}
                  onChange={(e) => setStationNameDraft(e.target.value)}
                />
                <p className="mt-1 text-[11px] text-slate-500">Este es el unico nombre del display y se sincroniza con la base de datos.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Modo</label>
                <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.mode || "departures"} onChange={(e) => update({ mode: e.target.value as Config["mode"] })}>
                  <option value="departures">Salidas</option>
                  <option value="arrivals">Llegadas</option>
                  <option value="mixed">Llegadas y salidas</option>
                  <option value="alternate">Alternar salidas y llegadas</option>
                </select>
                {displayedConfig?.mode === "alternate" && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                    Cambiar cada
                    <input
                      type="number"
                      min={5}
                      max={600}
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                      value={displayedConfig?.alternateSeconds ?? 30}
                      onChange={(e) => update({ alternateSeconds: Number(e.target.value) || 30 })}
                    />
                    segundos
                  </label>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Tipo de panel</label>
                <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.displayStyle || "tft"} onChange={(e) => update({ displayStyle: e.target.value as Config["displayStyle"] })}>
                  {DISPLAY_STYLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              {displayedConfig?.displayStyle === "solari_cercanias" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Rótulo de los trenes</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.solariTrainWord || "TRANVIA"} onChange={(e) => update({ solariTrainWord: e.target.value as Config["solariTrainWord"] })}>
                    <option value="TRANVIA">TRANVIA (como en las fotos del panel)</option>
                    <option value="CERC">CERC</option>
                  </select>
                </div>
              )}
              {(displayedConfig?.displayStyle === "solari_cercanias" || displayedConfig?.displayStyle === "solari_largo") && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Filas del panel</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={String(displayedConfig?.solariRows || 8)} onChange={(e) => update({ solariRows: Number(e.target.value) })}>
                    <option value="8">8 filas (panel completo)</option>
                    <option value="2">2 filas</option>
                    <option value="1">1 fila</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500">Salidas o llegadas según el modo del display. También con ?filas=1 o ?filas=2 en la dirección.</p>
                </div>
              )}
              {displayedConfig?.displayStyle === "solari_largo" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Columna «tren»</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.solariTrainCards || "text"} onChange={(e) => update({ solariTrainCards: e.target.value as Config["solariTrainCards"] })}>
                    <option value="text">Texto rotulado (años 80)</option>
                    <option value="image">Imágenes: logo del tipo de tren (años 2000)</option>
                    <option value="number">Número + tipo (maqueta: CV y material, «90 1900»)</option>
                  </select>
                </div>
              )}
              {displayedConfig?.displayStyle === "adif_led" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Color de las filas</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifLedColor || "ambar"} onChange={(e) => update({ adifLedColor: e.target.value as Config["adifLedColor"] })}>
                    <option value="ambar">Ámbar (Madrid)</option>
                    <option value="verde">Verde (Barcelona Sants)</option>
                    <option value="rojo">Rojo</option>
                    <option value="naranja">Naranja, avisos incluidos (València Nord)</option>
                  </select>
                  <label className="mt-3 block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Rótulos en otra lengua</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifRegional || ""} onChange={(e) => update({ adifRegional: e.target.value as Config["adifRegional"] })}>
                    <option value="">Solo castellano e inglés</option>
                    <option value="va">Valenciano (Salidas | Eixides)</option>
                    <option value="ca">Catalán (Salidas | Sortides)</option>
                    <option value="eu">Euskera (Salidas | Irteerak)</option>
                    <option value="gl">Gallego (Salidas | Saídas)</option>
                  </select>
                </div>
              )}
              {displayedConfig?.displayStyle === "adif_tft" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Modelo de monitor</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifTftModel || "zaragoza"} onChange={(e) => update({ adifTftModel: e.target.value as Config["adifTftModel"] })}>
                    <option value="zaragoza">Zaragoza-Delicias: letra de máquina, diez trenes</option>
                    <option value="moderno">Moderno: reloj, tres lenguas y franja de avisos (Cataluña)</option>
                  </select>
                  <label className="mt-3 block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Rótulos en otra lengua (modelo moderno)</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifRegional ?? ""} onChange={(e) => update({ adifRegional: e.target.value as Config["adifRegional"] })}>
                    <option value="">Solo castellano e inglés</option>
                    <option value="ca">Catalán (Salidas | Sortides)</option>
                    <option value="va">Valenciano (Salidas | Eixides)</option>
                    <option value="eu">Euskera</option>
                    <option value="gl">Gallego</option>
                  </select>
                </div>
              )}
              {displayedConfig?.displayStyle === "adif_anden" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Modelo de indicador</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifAndenModel || "cercanias"} onChange={(e) => update({ adifAndenModel: e.target.value as Config["adifAndenModel"] })}>
                    <option value="cercanias">Cercanías Madrid: naranja, con los minutos que faltan</option>
                    <option value="lleida">MP Electronics con reloj de agujas (Barcelona Sants, Lleida, Alcázar)</option>
                  </select>
                  {displayedConfig?.adifAndenModel === "lleida" && (
                    <>
                      <label className="mt-3 block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Lado de la vía</label>
                      <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifAndenSide || "left"} onChange={(e) => update({ adifAndenSide: e.target.value as Config["adifAndenSide"] })}>
                        <option value="left">Vía y franja verde a la izquierda, reloj a la derecha</option>
                        <option value="right">Reloj a la izquierda, vía y franja verde a la derecha</option>
                      </select>
                    </>
                  )}
                  <label className="mt-3 block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Rótulos en otra lengua</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.adifRegional ?? ""} onChange={(e) => update({ adifRegional: e.target.value as Config["adifRegional"] })}>
                    <option value="">Solo castellano e inglés</option>
                    <option value="ca">Catalán (Destino | Destinació)</option>
                    <option value="va">Valenciano (Destino | Destinació)</option>
                    <option value="eu">Euskera (Destino | Helmuga)</option>
                    <option value="gl">Gallego</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500">La vía es la «Vía de la pantalla»; el tren, el próximo de esa vía.</p>
                </div>
              )}
              {displayedConfig?.displayStyle === "metrovalencia" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Tipo de teleindicador</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.metroType || "lcd"} onChange={(e) => update({ metroType: e.target.value as Config["metroType"] })}>
                    <option value="lcd">Cristal líquido, con fila de avisos</option>
                    <option value="led">LED naranja, con reloj</option>
                    <option value="rojo">LED rojos, 4 trenes y avisos (andenes de superficie)</option>
                    <option value="rojo_reloj">LED rojos con «Hora · Línia · Destinació» y reloj</option>
                  </select>
                </div>
              )}
              {displayedConfig?.displayStyle === "ave_led" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Cara del tablero</label>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" value={displayedConfig?.aveFace || "white"} onChange={(e) => update({ aveFace: e.target.value as Config["aveFace"] })}>
                    <option value="white">Blanca, «Sortides / Salidas» (2005-2006)</option>
                    <option value="adif">De ADIF (desde 2009)</option>
                  </select>
                  <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={displayedConfig?.aveCatalan !== false} onChange={(e) => update({ aveCatalan: e.target.checked })} />
                    Rótulos también en catalán («Sortides / Arribades»)
                  </label>
                </div>
              )}
              {usesScreenPlatform(displayedConfig?.displayStyle) && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía del panel</label>
                  <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none" placeholder="Vacío = próxima salida" value={displayedConfig?.screenPlatform || ""} onChange={(e) => update({ screenPlatform: e.target.value })} />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Región / ciudad</label>
                <select
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={displayedConfig?.routeRegion || ""}
                  onChange={(e) => update({ routeRegion: e.target.value })}
                >
                  <option value="">Todas las regiones</option>
                  {routeRegions.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Idiomas</label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {displayedLanguages.map((language) => (
                    <span key={language} className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-100 px-3 py-1 text-xs font-semibold text-blue-900">
                      {LANGUAGES[language]}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(LANGUAGES).map(([code, name]) => {
                    const language = code as Language;
                    const active = displayedLanguages.includes(language);
                    return (
                      <label
                        key={code}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition ${active ? "border-blue-200 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) => toggleDisplayLanguage(language, e.target.checked)}
                        />
                        <span>{name}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500 mt-2">El primer idioma es el principal. Los anuncios y las voces pueden usar cualquiera de los idiomas seleccionados.</p>
              </div>
              <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    checked={displayedConfig?.autoAnnounce === true}
                    onChange={(e) => update({ autoAnnounce: e.target.checked })}
                  />
                  Megafonía automática
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  La pantalla pública anuncia sola los cambios de sus trenes, con las plantillas y voces de este display.
                  Requiere que la pantalla esté abierta y que alguien toque una vez «activar megafonía» al abrirla
                  (o instalarla como app). Los trenes que ya estaban al cargar no se anuncian.
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {([
                    ["pre_departure", "5 min antes: destino, paradas y vía"],
                    ["ready_to_depart", "1 min antes: «va a efectuar su salida»"],
                    ["imminent_departure", "Estado «Salida inmediata»: «no intenten acceder al tren»"],
                    ["arriving", "Estado «Entrando en vía»: «está efectuando su entrada»"],
                    ["boarding", "Embarque (solo si se pone el estado a mano)"],
                    ["delay", "Retrasos"],
                    ["cancelled", "Cancelaciones"],
                    ["platform_change", "Cambios de vía (con sector)"],
                  ] as const).map(([key, label]) => {
                    const events = displayedConfig?.autoAnnounceEvents ?? ["pre_departure", "ready_to_depart", "imminent_departure", "arriving", "delay", "cancelled", "platform_change"];
                    return (
                      <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          disabled={displayedConfig?.autoAnnounce !== true}
                          checked={events.includes(key)}
                          onChange={(e) =>
                            update({ autoAnnounceEvents: e.target.checked ? [...events.filter((x) => x !== key), key] : events.filter((x) => x !== key) })
                          }
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    checked={displayedConfig?.randomAnnounce === true}
                    disabled={displayedConfig?.autoAnnounce !== true}
                    onChange={(e) => update({ randomAnnounce: e.target.checked })}
                  />
                  Avisos generales aleatorios
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  De vez en cuando suena un aviso de estación o andén (línea amarilla, equipaje desatendido, prohibido fumar,
                  billete obligatorio…) en los idiomas del display. Puedes editar sus textos, desactivarlos o añadir avisos propios.
                  Requiere la megafonía automática.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-700">
                  <label className="flex items-center gap-2">
                    Cada unos
                    <input
                      type="number"
                      min={1}
                      max={120}
                      disabled={displayedConfig?.randomAnnounce !== true || displayedConfig?.autoAnnounce !== true}
                      value={displayedConfig?.randomAnnounceMinutes ?? 10}
                      onChange={(e) => update({ randomAnnounceMinutes: Math.min(120, Math.max(1, Number(e.target.value) || 10)) })}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1"
                    />
                    minutos
                  </label>
                  {([
                    ["platform", "Andén"],
                    ["station", "Estación"],
                    ["works", "Obras e incidencias"],
                  ] as const).map(([key, label]) => {
                    const scopes: ("platform" | "station" | "works")[] = displayedConfig?.randomAnnounceScopes ?? ["platform", "station"];
                    return (
                      <label key={key} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={displayedConfig?.randomAnnounce !== true || displayedConfig?.autoAnnounce !== true}
                          checked={scopes.includes(key)}
                          onChange={(e) => update({ randomAnnounceScopes: e.target.checked ? [...scopes.filter((x) => x !== key), key] : scopes.filter((x) => x !== key) })}
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
                <RandomAnnounceEditor
                  texts={displayedConfig?.randomAnnounceTexts}
                  onChange={(randomAnnounceTexts) => update({ randomAnnounceTexts })}
                  languages={displayedLanguages}
                  config={displayedConfig}
                />
              </div>
              <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">Jingles y audios de pre-anuncio</p>
                <p className="mt-1 text-xs text-slate-500">
                  Un sonido (OGG, Opus o MP3, hasta 5 MB) que suena justo antes de la voz en este display. Con varios idiomas suena una sola
                  vez, antes del primero. Tiene prioridad sobre los audios del tipo de tren, del operador y de la estación. Se guarda al subirlo.
                </p>
                <div className="mt-3 space-y-3">
                  {([
                    ["train", "Antes de los trenes", "Embarque, salida, llegada…"],
                    ["incident", "Antes de retrasos, cancelaciones y cambios de vía", "Si no hay, se usa el de los trenes."],
                    ["general", "Antes de los avisos generales", "Línea amarilla, equipajes, prohibido fumar…"],
                  ] as const).map(([slot, label, hint]) => {
                    const url = displayedConfig?.jingles?.[slot];
                    return (
                      <div key={slot} className="rounded-lg border border-slate-200 bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-slate-800">{label}</p>
                            <p className="text-xs text-slate-500">{hint}</p>
                          </div>
                          {url && (
                            <button
                              type="button"
                              disabled={jingleBusy !== null}
                              onClick={() => changeJingle(slot, null)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                        {url && <audio src={fileUrl(url) ?? undefined} controls className="mt-2 h-9 w-full" />}
                        <input
                          type="file"
                          aria-label={`${label}: ${url ? "sustituir" : "subir"} audio`}
                          accept=".ogg,.opus,.mp3,audio/ogg,audio/opus,audio/mpeg"
                          disabled={jingleBusy !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) changeJingle(slot, file);
                          }}
                          className="mt-2 block w-full text-xs text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
                        />
                        {jingleBusy === slot && <p className="mt-1 text-xs text-slate-500">Guardando…</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Voz por idioma</label>
                <p className="mb-2 text-xs text-slate-500">Voz de la megafonía de este display en cada idioma. «Automática» usa la general de Admin → Voz e idiomas o, si no hay, una local del idioma.</p>
                <div className="space-y-2">
                  {displayedLanguages.map((language) => {
                    const map = (() => {
                      try {
                        return JSON.parse(displayedConfig?.tts_voice_map || "{}") as Record<string, string>;
                      } catch {
                        return {} as Record<string, string>;
                      }
                    })();
                    const value = map[language] || "";
                    return (
                      <div key={language} className="flex flex-wrap items-center gap-2">
                        <span className="w-24 shrink-0 text-sm font-medium text-slate-700">{LANGUAGES[language]}</span>
                        <select
                          aria-label={`Voz en ${LANGUAGES[language]}`}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                          value={value}
                          onChange={(e) => update({ tts_voice_map: JSON.stringify({ ...map, [language]: e.target.value }) })}
                        >
                          <option value="">Automática</option>
                          <VoiceOptions voices={voices} language={language} selected={value} />
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const cfg = { ...(globalConfig || {}), ...(displayedConfig || {}) };
                            stopSpeaking();
                            speak(
                              ({ es: "Prueba de voz en español.", ca: "Prova de veu en català.", va: "Prova de veu en valencià.", en: "Voice test in English.", fr: "Test de voix en français.", eu: "Euskarazko ahots proba.", gl: "Proba de voz en galego." } as Record<string, string>)[language] || "Prueba de voz.",
                              { ...loadVoiceSettings(cfg as any), voiceURI: getVoiceURIForLanguage(cfg as any, language) },
                              language,
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                          aria-label={`Probar la voz en ${LANGUAGES[language]}`}
                        >
                          <Volume2 size={14} aria-hidden="true" /> Probar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Logo URL</label>
                <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.logo_url || ""} onChange={(e) => update({ logo_url: e.target.value })} />
              </div>
            </div>
          </div>
          </section>
          )}

          {activeTab === "platforms" && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Vías y sectores</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía mínima</label>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={displayedConfig?.platformMin || "1"}
                  onChange={(e) => update({ platformMin: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Vía máxima</label>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={displayedConfig?.platformMax || "8"}
                  onChange={(e) => update({ platformMax: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={displayedConfig?.platformAllowEmpty !== false}
                  onChange={(e) => update({ platformAllowEmpty: e.target.checked })}
                />
                Permitir sin vía
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Sector mínimo</label>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={displayedConfig?.sectorMin || "A"}
                  onChange={(e) => update({ sectorMin: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Sector máximo</label>
                <input
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  value={displayedConfig?.sectorMax || "D"}
                  onChange={(e) => update({ sectorMax: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={displayedConfig?.sectorAllowEmpty !== false}
                  onChange={(e) => update({ sectorAllowEmpty: e.target.checked })}
                />
                Permitir sin sector
              </label>
              <label className="flex items-center gap-3 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={displayedConfig?.showDestinationIcon !== false}
                  onChange={(e) => update({ showDestinationIcon: e.target.checked })}
                />
                Mostrar icono antes del destino
              </label>
            </div>
          </div>
          </section>
          )}

          {activeTab === "style" && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Estilo y reloj</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Fondo</label>
                <input type="color" className="w-full h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-1 py-1" value={displayedConfig?.bgColor || "#050a14"} onChange={(e) => update({ bgColor: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Cabecera</label>
                <input type="color" className="w-full h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-1 py-1" value={displayedConfig?.headerBgColor || "#BFEFD5"} onChange={(e) => update({ headerBgColor: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Texto cabecera</label>
                <input type="color" className="w-full h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-1 py-1" value={displayedConfig?.headerTextColor || "#102341"} onChange={(e) => update({ headerTextColor: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Fila principal</label>
                <input type="color" className="w-full h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-1 py-1" value={displayedConfig?.rowBgColor || "#1A3254"} onChange={(e) => update({ rowBgColor: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Fila alterna</label>
                <input type="color" className="w-full h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-1 py-1" value={displayedConfig?.altBgColor || "#102341"} onChange={(e) => update({ altBgColor: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Reloj</label>
                <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.clockMode || "real"} onChange={(e) => update({ clockMode: e.target.value as Config["clockMode"] })}>
                  <option value="real">Sistema</option>
                  <option value="fake">Ficticio</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Hora ficticia</label>
                <input type="time" step="1" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.clockFakeTime || "12:00:00"} onChange={(e) => update({ clockFakeTime: e.target.value })} disabled={(displayedConfig?.clockMode || "real") !== "fake"} />
                {(displayedConfig?.clockMode || "real") === "fake" && (
                  <div className="mt-2">
                    <p className="text-xs text-slate-600">
                      {isClockRunning(displayedConfig) ? "● En marcha" : "■ Parado"} · al fijar la hora el reloj queda parado.
                      Los botones mueven a la vez todos los displays con reloj ficticio (guarda antes la hora).
                    </p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {([
                        ["start", "▶ Iniciar"],
                        ["pause", "⏸ Pausar"],
                        ["restart", "⟲ Reiniciar"],
                      ] as const).map(([action, label]) => (
                        <button
                          key={action}
                          type="button"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-blue-900 hover:bg-slate-50"
                          onClick={() => controlClock(action)}
                          title={action === "restart" ? "Vuelve a la hora fijada, parado, y pone otra vez como «Programado» los trenes salidos" : undefined}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Avance</label>
                <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.clockFakeStepSeconds || "1"} onChange={(e) => update({ clockFakeStepSeconds: e.target.value })} disabled={(displayedConfig?.clockMode || "real") !== "fake"}>
                  {["1", "2", "5", "10", "15"].map((seconds) => (
                    <option key={seconds} value={seconds}>{seconds}s / segundo</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Pie</label>
                <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={displayedConfig?.footerText || ""} onChange={(e) => update({ footerText: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <NoticeFields config={displayedConfig} onChange={update} />
              </div>
            </div>
          </div>
          </section>
          )}

          {activeTab === "trains" && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Trenes del display</h3>
                <p className="text-sm text-slate-500">{trains.length} trenes asociados</p>
              </div>
              <div className="flex flex-wrap gap-2 justify-end">
                <button onClick={() => openTrainEditor()} disabled={busy || trainSaving} className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
                  Añadir tren
                </button>
                <div className="flex min-w-[16rem] max-w-md flex-1 gap-2">
                  <RoutePicker stationName={displayedStation?.name} value={genRouteCode} onChange={setGenRouteCode} className="!py-2" />
                  <button onClick={generateTrain} disabled={busy} className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
                    Generar
                  </button>
                </div>
                <button onClick={exportTrains} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
                  Exportar trenes
                </button>
                <button onClick={clearTrains} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-60">
                  Vaciar
                </button>
              </div>
            </div>

            {trains.length === 0 ? (
              <div className="text-slate-500 text-sm py-4">No hay trenes para este display.</div>
            ) : (
              <div className="overflow-auto rounded-xl border border-slate-200 bg-white max-h-[70vh]">
                <table className="w-full text-[13px]">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                    <tr className="text-xs uppercase tracking-wide text-slate-500">
                      <th className="text-left py-2 px-3">Hora</th>
                      <th className="text-left py-2 px-3">Número</th>
                      <th className="text-left py-2 px-3">Tipo</th>
                      <th className="text-left py-2 px-3">Operador</th>
                      <th className="text-left py-2 px-3">Destino</th>
                      <th className="text-left py-2 px-3">Vía</th>
                      <th className="text-center py-2 px-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {trains.map((train) => (
                      <tr key={train.id} className="hover:bg-slate-50 transition">
                        <td className="py-2 px-3 whitespace-nowrap font-mono text-slate-700">
                          <div className="flex flex-col gap-0.5">
                            <div className="font-semibold text-xs">{train.scheduled_time}</div>
                            {train.expected_time !== train.scheduled_time && (
                              <div className="text-xs text-teal-700">Est. {train.expected_time}</div>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 font-mono text-blue-900 font-semibold whitespace-nowrap">
                          {train.number}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {train.type_color ? (
                              <span
                                className="inline-flex items-center justify-center rounded px-2 py-0.5 text-xs font-bold text-white"
                                style={{ backgroundColor: train.type_color, minWidth: "3rem" }}
                              >
                                {train.type_code || "—"}
                              </span>
                            ) : (
                              <span className="text-slate-900 text-xs">{train.type_code || "—"}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap truncate max-w-[8rem]">
                          {train.operator_name || "—"}
                        </td>
                        <td className="py-2 px-3 text-slate-900">
                          <div className="flex items-center gap-1.5 truncate">
                            {train.type_destination_icon && (
                              <img src={fileUrl(train.type_destination_icon) || ""} alt="" style={{ height: "1em", width: "auto", flexShrink: 0, objectFit: "contain" }} onError={(e) => handleImgError(e, train.destination || "Destino")} />
                            )}
                            <span className="truncate">{train.destination}</span>
                          </div>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            train.status === "Departed" ? "bg-slate-100 text-slate-500" :
                            train.status === "NextDeparture" ? "bg-sky-50 text-sky-800" :
                            train.status === "ImminentDeparture" ? "bg-orange-100 text-orange-800" :
                            train.status === "Arriving" ? "bg-emerald-50 text-emerald-800" :
                            train.status === "Boarding" ? "bg-teal-50 text-teal-800" :
                            train.status === "Delayed" ? "bg-amber-100 text-amber-800" :
                            train.status === "Cancelled" ? "bg-red-100 text-red-800" :
                            "bg-blue-50 text-blue-900"
                          }`}>
                            {formatPlatform(train)}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => openTrainEditor(train)}
                              disabled={busy || trainSaving}
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              title="Editar"
                              aria-label={`Editar tren ${train.number}`}
                            >
                              <Pencil size={14} aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => announceRow(train)}
                              disabled={announcingId === train.id}
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-blue-900 hover:bg-blue-50 disabled:opacity-60"
                              title="Anunciar"
                              aria-label={`Anunciar tren ${train.number}`}
                            >
                              <Volume2 size={14} aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => deleteTrain(train.id)}
                              className="rounded-md border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                              title="Eliminar"
                              aria-label={`Eliminar tren ${train.number}`}
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          </section>
          )}

          {activeTab === "types" && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col">
                <div className="mb-4">
                  <h3 className="text-lg font-bold text-slate-900">Tipos de tren</h3>
                  <p className="text-sm text-slate-500">Edita icono para destino por tipo de tren</p>
                </div>

                <div className="overflow-auto rounded-lg border border-slate-200 max-h-[70vh]">
                  <div className="grid gap-3 p-4">
                    {trainTypes.map((type) => (
                      <div key={type.id} className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex items-center gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            {type.color && (
                              <span
                                className="inline-flex items-center justify-center rounded px-3 py-1 text-xs font-bold text-white min-w-12"
                                style={{ backgroundColor: type.color }}
                              >
                                {type.code}
                              </span>
                            )}
                            <span className="font-semibold text-slate-900">{type.name}</span>
                          </div>
                          {type.destination_icon_url && (
                            <div className="text-xs text-slate-500 mb-2">Icono: {type.destination_icon_url}</div>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            const input = document.createElement("input");
                            input.type = "file";
                            input.accept = "image/*";
                            input.onchange = async (e) => {
                              const file = (e.target as HTMLInputElement).files?.[0];
                              if (file) {
                                try {
                                  await api.updateTrainType(type.id, type.code, type.name, type.color, undefined, file);
                                  setTrainTypes(await api.listTrainTypes());
                                  await reloadTrains();
                                  flash(`Icono de ${type.code} actualizado`);
                                } catch (err: any) {
                                  await noticeDialog("No se pudo subir el icono", err?.message || "Comprueba que es una imagen PNG, JPG, GIF o WebP.");
                                }
                              }
                            };
                            input.click();
                          }}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                        >
                          {type.destination_icon_url ? "Cambiar" : "Agregar"} icono
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {announcePick && (
        <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="announce-title" className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="announce-title" className="text-lg font-bold text-slate-900">Locuciones del tren {announcePick.train.number || ""}</h3>
                <p className="mt-1 text-sm text-slate-500">Pulsa un altavoz para escuchar esa locución en ese idioma.</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={stopAnnouncement} className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100">
                  Detener
                </button>
                <button type="button" onClick={() => { stopAnnouncement(); setAnnouncePick(null); }} className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center" aria-label="Cerrar">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-5 space-y-3">
              {ANNOUNCEMENT_GROUPS.map((group, gi) => (
              <details key={group.label} open={gi === 0} className="group rounded-lg border border-slate-200">
                <summary className="cursor-pointer select-none px-3 py-2 text-sm font-bold text-slate-900">{group.label} <span className="font-normal text-slate-500">({group.types.length})</span></summary>
                <div className="space-y-3 p-3 pt-0">
              {group.types.map((type) => (
                <section key={type} className="rounded-lg border border-slate-200 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-800">{ANNOUNCEMENT_TYPE_LABELS[type]}</h4>
                    {displayedLanguages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void runAnnouncement(announcePick.train, displayedLanguages, type)}
                        className="text-xs font-medium text-blue-900 hover:underline"
                      >
                        Todos los idiomas seguidos
                      </button>
                    )}
                  </div>
                  <ul className="space-y-1.5">
                    {displayedLanguages.map((lang) => {
                      const tpl = getAnnouncementTemplate(announceConfig() as any, type, lang, announcePick.train);
                      // Los datos que se preguntarán se ven como ‹Minutos de retraso›.
                      const holes = Object.fromEntries(placeholdersToAsk(tpl, announcePick.train, lang, type).map((a) => [a.key, `‹${a.label}›`]));
                      const text = renderTemplate(tpl, announcePick.train, lang, holes);
                      return (
                        <li key={lang} className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => void runAnnouncement(announcePick.train, [lang], type)}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                            aria-label={`${ANNOUNCEMENT_TYPE_LABELS[type]} en ${LANGUAGES[lang] || lang}`}
                          >
                            <Volume2 size={14} aria-hidden="true" /> {lang.toUpperCase()}
                          </button>
                          <span className="pt-1 text-xs text-slate-600 break-words">{text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
                </div>
              </details>
              ))}
            </div>
          </div>
        </div>
      )}

      {editingTrain && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="dc-train-title" className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
              <div>
                <h3 id="dc-train-title" className="text-xl font-bold text-slate-900">{editingTrain.id ? "Editar tren" : "Añadir tren"}</h3>
                <p className="text-xs text-slate-500">{displayedStation.short || displayedStation.name}</p>
              </div>
              <button
                onClick={() => setEditingTrain(null)}
                className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center"
                aria-label="Cerrar"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="p-5">
              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Número</div>
                  <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.number || ""} onChange={(e) => setEditingTrain({ ...editingTrain, number: e.target.value })} />
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Estado</div>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.status || "Scheduled"} onChange={(e) => setEditingTrain({ ...editingTrain, status: e.target.value as Train["status"] })}>
                    <option value="Scheduled">Programado</option>
                    <option value="NextDeparture">Próxima salida</option>
                    <option value="ImminentDeparture">Salida inmediata</option>
                    <option value="Arriving">Entrando en vía</option>
                    <option value="Boarding">Embarque</option>
                    <option value="Delayed">Retrasado</option>
                    <option value="Departed">Salido</option>
                    <option value="Arrived">Llegado</option>
                    <option value="Cancelled">Cancelado</option>
                  </select>
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Operador</div>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.operator_id ?? ""} onChange={(e) => setEditingTrain({ ...editingTrain, operator_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">—</option>
                    {operators.map((op) => (
                      <option key={op.id} value={op.id}>{op.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Tipo</div>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.train_type_id ?? ""} onChange={(e) => setEditingTrain({ ...editingTrain, train_type_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">—</option>
                    {trainTypes.map((type) => (
                      <option key={type.id} value={type.id}>{type.code} — {type.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Origen</div>
                  <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.origin || ""} onChange={(e) => setEditingTrain({ ...editingTrain, origin: e.target.value })} />
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Procedente de (megafonía)</div>
                  <input
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                    placeholder="Opcional: Jaén, Linares-Baeza"
                    value={editingTrain.from_places || ""}
                    onChange={(e) => setEditingTrain({ ...editingTrain, from_places: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Lugares separados por comas. La voz dice «procedente de Jaén y Linares-Baeza» en lugar del origen. No cambia lo que se ve en los paneles.
                  </p>
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Destino</div>
                  <input className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.destination || ""} onChange={(e) => setEditingTrain({ ...editingTrain, destination: e.target.value })} />
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Imagen personalizada destino</div>
                  <input
                    type="file"
                    accept="image/*"
                    id={`train-icon-${editingTrain.id || 'new'}`}
                    className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-800 cursor-pointer"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setTrainIconMode("custom");
                        setEditingTrain({ ...editingTrain, custom_icon_file: file });
                      }
                    }}
                  />
                  {editingTrain.custom_icon_url && (
                    <div className="mt-2 text-xs text-slate-500">
                      Imagen actual: {editingTrain.custom_icon_url}
                    </div>
                  )}
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Mostrar</div>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={trainIconMode} onChange={(e) => setTrainIconMode(e.target.value as typeof trainIconMode)}>
                    <option value="none">No mostrar imagen</option>
                    <option value="custom">Imagen personalizada</option>
                    <option value="destination">Icono de destino (tipo tren)</option>
                    <option value="type">Logo de tipo de tren</option>
                    <option value="operator">Logo de operador</option>
                  </select>
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Hora programada</div>
                  <input type="time" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.scheduled_time || "12:00"} onChange={(e) => setEditingTrain({ ...editingTrain, scheduled_time: e.target.value })} />
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Hora estimada</div>
                  <input type="time" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.expected_time || "12:00"} onChange={(e) => setEditingTrain({ ...editingTrain, expected_time: e.target.value })} />
                </label>
                <label className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Vía</div>
                  <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500" value={editingTrain.platform && editingTrain.platform !== "-" ? editingTrain.platform : ""} onChange={(e) => setEditingTrain({ ...editingTrain, platform: e.target.value, ...(!e.target.value || e.target.value.toUpperCase() === "BUS" ? { sector: "" } : {}) })}>
                    {modalPlatformOptions.map((platform) => (
                      <option key={platform || "empty"} value={platform}>
                        {platformLabel(platform)}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset className="block" disabled={!editingTrain.platform || editingTrain.platform === "-" || String(editingTrain.platform).toUpperCase() === "BUS"} title="El sector necesita una vía">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Sectores</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {modalSectorOptions.filter(Boolean).map((sector) => {
                      const chosen = String(editingTrain.sector || "").split(/[,;/\s]+/).filter((x) => x && x !== "-");
                      const on = chosen.includes(sector);
                      return (
                        <label key={sector} className={`cursor-pointer select-none rounded-lg border px-2.5 py-1.5 text-sm font-semibold ${on ? "border-blue-900 bg-blue-900 text-white" : "border-slate-200 bg-white text-slate-700"} has-[:disabled]:opacity-50`}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={on}
                            onChange={() => {
                              const next = on ? chosen.filter((x) => x !== sector) : [...chosen, sector];
                              next.sort((a, b) => modalSectorOptions.indexOf(a) - modalSectorOptions.indexOf(b));
                              setEditingTrain({ ...editingTrain, sector: next.join(", ") });
                            }}
                          />
                          {sector}
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">Se pueden marcar varios: la voz dice «sectores A y B».</p>
                </fieldset>
                <div className="block">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Características (megafonía)</div>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={!!editingTrain.short_train} onChange={(e) => setEditingTrain({ ...editingTrain, short_train: e.target.checked })} />
                    Tren corto
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700 mt-1">
                    <input type="checkbox" checked={!!editingTrain.accessible} onChange={(e) => setEditingTrain({ ...editingTrain, accessible: e.target.checked })} />
                    Tren accesible
                  </label>
                </div>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Observaciones</div>
                  <textarea className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 min-h-24 resize-y" value={editingTrain.observations || ""} onChange={(e) => setEditingTrain({ ...editingTrain, observations: e.target.value })} />
                </label>
                <label className="block md:col-span-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Paradas intermedias</div>
                  <textarea
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 min-h-24 resize-y"
                    placeholder="Una parada por línea. Usa ';' para separar en la misma línea."
                    value={editingStopsText}
                    onChange={(e) => setEditingStopsText(e.target.value)}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 mt-5">
                <button
                  type="button"
                  onClick={announceEditing}
                  className="mr-auto inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <Volume2 size={16} aria-hidden="true" /> Escuchar locución
                </button>
                <button type="button" onClick={stopAnnouncement} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50" aria-label="Detener la locución">
                  Detener
                </button>
                <button onClick={() => setEditingTrain(null)} disabled={trainSaving} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
                  Cancelar
                </button>
                <button onClick={saveTrain} disabled={trainSaving} className="inline-flex items-center justify-center rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60">
                  {trainSaving ? "Guardando..." : "Guardar tren"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
