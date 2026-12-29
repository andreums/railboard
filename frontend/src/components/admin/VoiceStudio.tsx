import { useEffect, useState } from "react";
import { api, usersApi, type Station } from "../../lib/api";
import { useActiveOrgRole } from "./OrgSwitcher";
import { confirmDialog } from "./dialogs";
import {
  assignProfile, audioUrl, emptyProfile, formatPronunciations, parsePronunciations, voiceApi, VOICE_LANGS,
  type Announcement, type Catalog, type Effects, type HistoryEntry, type Profile, type Synthesis, type VoiceStatus,
} from "../../lib/voiceStudio";

const card = "rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4";
const label = "block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1";
const field = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none";
const primary = "rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondary = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50";

const EFFECT_TOGGLES: { key: "station_speaker" | "compression" | "equalizer" | "chime" | "normalize"; label: string }[] = [
  { key: "station_speaker", label: "Altavoz de estación" },
  { key: "compression", label: "Compresión" },
  { key: "equalizer", label: "Ecualización" },
  { key: "chime", label: "Señal previa" },
  { key: "normalize", label: "Igualar volumen" },
];

const TEMPLATES: { id: string; label: string; fields: string[] }[] = [
  { id: "arrival", label: "Próxima llegada", fields: ["service", "destination", "platform"] },
  { id: "departure", label: "Salida de tren", fields: ["service", "destination", "platform"] },
  { id: "platform_change", label: "Cambio de vía", fields: ["service", "destination", "platform"] },
  { id: "delay", label: "Retraso", fields: ["service", "destination", "delay"] },
  { id: "cancellation", label: "Cancelación", fields: ["service", "destination"] },
  { id: "non_stop", label: "Tren sin parada", fields: ["platform"] },
  { id: "last_call", label: "Último aviso", fields: ["service", "destination", "platform"] },
  { id: "connections", label: "Correspondencias", fields: ["connections"] },
  { id: "final_station", label: "Estación de destino", fields: ["destination"] },
  { id: "intermediate_stops", label: "Paradas intermedias", fields: ["service", "destination", "stops"] },
];
const FIELD_LABEL: Record<string, string> = { service: "Tren", destination: "Destino", platform: "Vía", delay: "Minutos de retraso", connections: "Correspondencias", stops: "Paradas (separadas por comas)" };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Player({ id, title, onError }: { id: string; title: string; onError?: () => void }) {
  return (
    <div>
      <span className={label}>{title}</span>
      <audio controls preload="none" src={audioUrl(id)} className="w-full" onError={onError} aria-label={title} />
    </div>
  );
}

function CloneCard({ busy, onClone }: { busy: boolean; onClone: (input: Parameters<typeof voiceApi.cloneVoice>[0]) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [speaker, setSpeaker] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [shared, setShared] = useState(false);
  return (
    <form
      className={card}
      aria-label="Clonar voz"
      onSubmit={(e) => {
        e.preventDefault();
        const target = e.currentTarget;
        if (file) void onClone({ file, name, speaker, consent, public: shared }).then((ok) => {
          if (!ok) return;
          target.reset();
          setName(""); setSpeaker(""); setFile(null); setConsent(false); setShared(false);
        });
      }}
    >
      <h2 className="text-base font-bold text-slate-900">Clonar voz (experimental)</h2>
      <p className="text-xs text-slate-500">Sube entre 20 y 60 segundos de una sola persona hablando, sin música ni ruido. Se copia el timbre; el acento y la entonación son los de la voz base. La grabación no se guarda.</p>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">La voz clonada se entiende peor que la normal y puede deformar alguna palabra. Escucha cada anuncio antes de usarlo.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className={label}>Nombre de la voz</span><input className={field} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span className={label}>Persona que habla</span><input className={field} required minLength={2} maxLength={80} value={speaker} onChange={(e) => setSpeaker(e.target.value)} /></label>
        <label className="sm:col-span-2"><span className={label}>Audio (WAV, MP3, M4A u OGG; máx. 15 MB)</span><input className={field} type="file" required accept="audio/*,.m4a,.ogg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />Es mi voz, o esta persona me ha autorizado expresamente a clonarla.</label>
      <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />Permitir su uso en las pantallas. Son públicas: cualquiera con la dirección podría generar frases con esta voz.</label>
      <button type="submit" className={primary} disabled={busy || !file || !consent}>{busy ? "Procesando…" : "Clonar voz"}</button>
    </form>
  );
}

function EffectControls({ value, onChange }: { value: Effects; onChange: (e: Effects) => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {EFFECT_TOGGLES.map((t) => (
          <label key={t.key} className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={value[t.key]} onChange={(e) => onChange({ ...value, [t.key]: e.target.checked })} /> {t.label}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={value.band_filter !== null} onChange={(e) => onChange({ ...value, band_filter: e.target.checked ? [300, 3400] : null })} /> Filtro de frecuencias
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["reverb", "distortion"] as const).map((key) => (
          <label key={key} className="text-sm text-slate-700">
            {key === "reverb" ? "Reverberación" : "Distorsión analógica"}: {Math.round(value[key] * 100)} %
            <input type="range" min={0} max={1} step={0.05} value={value[key]} onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })} className="w-full" />
          </label>
        ))}
        {value.band_filter &&
          [0, 1].map((i) => (
            <label key={i} className="text-sm text-slate-700">
              {i === 0 ? "Corte grave (Hz)" : "Corte agudo (Hz)"}
              <input type="number" className={field} value={value.band_filter![i]} onChange={(e) => {
                const band = [...value.band_filter!] as [number, number];
                band[i] = Number(e.target.value);
                onChange({ ...value, band_filter: band });
              }} />
            </label>
          ))}
      </div>
    </div>
  );
}

/** Voces, perfiles de megafonía, pruebas, anuncios e historial. */
export default function VoiceStudio() {
  const role = useActiveOrgRole();
  const canEdit = role !== "viewer";
  const [platform, setPlatform] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // prueba
  const [voice, setVoice] = useState("moderna.es");
  const [text, setText] = useState("Atención. El tren regional con destino a València Nord efectuará su entrada por la vía número dos.");
  const [effects, setEffects] = useState<Effects | null>(null);
  const [sample, setSample] = useState<Synthesis | null>(null);
  // anuncio
  const [template, setTemplate] = useState("arrival");
  const [variables, setVariables] = useState<Record<string, string>>({ service: "regional", destination: "València Nord", platform: "2" });
  const [languages, setLanguages] = useState<string[]>(["es", "va", "en"]);
  const [announceProfile, setAnnounceProfile] = useState("moderna");
  const [stationId, setStationId] = useState<number | "">("");
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  // perfiles y estación
  const [editing, setEditing] = useState<Profile | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [pronunciations, setPronunciations] = useState("");
  const [assignStation, setAssignStation] = useState<number | "">("");
  const [assignProfileId, setAssignProfileId] = useState("moderna");
  const [stationMap, setStationMap] = useState<Record<string, string>>({});

  const load = async () => {
    try {
      const [s, c, h] = await Promise.all([voiceApi.status(), voiceApi.catalog().catch(() => null), voiceApi.history()]);
      setStatus(s);
      setCatalog(c);
      setHistory(h);
    } catch (e) {
      setError(messageOf(e));
    }
  };
  useEffect(() => {
    void load();
    void api.listStations().then(setStations).catch(() => setStations([]));
    void usersApi.session().then((s) => setPlatform(Boolean(s.user?.is_platform_admin))).catch(() => setPlatform(false));
  }, []);

  useEffect(() => {
    if (assignStation === "") return;
    void voiceApi.stationConfig(assignStation).then((c) => {
      try { setStationMap(JSON.parse(c.tts_voice_map || "{}")); } catch { setStationMap({}); }
    }).catch((e) => setError(messageOf(e)));
  }, [assignStation]);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (done) setNotice(done);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const cloneVoice = async (input: Parameters<typeof voiceApi.cloneVoice>[0]) => {
    let ok = false;
    await run(async () => {
      const profile = await voiceApi.cloneVoice(input);
      ok = true;
      await load();
      setVoice(`${profile.id}.es`);
      setEffects(null);
    }, "Voz clonada. Ya está seleccionada en la prueba de voz: pulsa escuchar.");
    return ok;
  };

  if (status && !status.enabled) {
    return <p className={card}>Voice Studio necesita el servicio <code>railboard-voice</code> (se levanta con Docker). Las voces del navegador siguen disponibles en «Voz e idiomas».</p>;
  }

  const profiles = catalog?.profiles ?? [];
  const profileOf = (id: string) => profiles.find((p) => p.id === id.split(".")[0]);
  const listen = () => run(async () => {
    const lang = voice.split(".")[1];
    const chosen = effects ?? undefined;
    setSample(await voiceApi.preview({ text, voice, ...(chosen ? { effects: chosen } : {}), ...(lang && chosen ? { chime: chosen.chime } : {}) }));
    void voiceApi.status().then(setStatus);
  });
  const announce = () => run(async () => {
    const needed = TEMPLATES.find((t) => t.id === template)!.fields;
    const values = Object.fromEntries(needed.map((k) => [k, variables[k] ?? ""]));
    const payload = needed.includes("stops") ? { ...values, stops: values.stops.split(",").map((x) => x.trim()).filter(Boolean) } : values;
    setAnnouncement(await voiceApi.announce({ voice: announceProfile, languages, template, variables: payload as Record<string, string>, ...(stationId ? { station_id: stationId } : {}) }));
    setHistory(await voiceApi.history());
  });
  /** La caché puede haberse vaciado: se vuelve a generar el anuncio con los mismos textos. */
  const regenerate = (entry: HistoryEntry) => run(async () => {
    const out = await voiceApi.announce({ voice: entry.voice, languages: entry.parts.map((p) => p.language), texts: Object.fromEntries(entry.parts.map((p) => [p.language, p.text])) });
    setAnnouncement(out);
    setHistory(await voiceApi.history());
  }, "Anuncio regenerado: está arriba, en «Anuncio ferroviario».");

  const edit = (profile: Profile, fresh = false) => {
    setEditing({ ...profile, effects: { ...profile.effects } });
    setIsNew(fresh);
    setPronunciations(formatPronunciations(profile.pronunciations));
  };
  const save = () => run(async () => {
    const body = { ...editing!, pronunciations: parsePronunciations(pronunciations), consent: editing!.own_voice ? editing!.consent : null };
    await (isNew ? voiceApi.createProfile(body) : voiceApi.updateProfile(body));
    setEditing(null);
    await load();
  }, "Perfil guardado. Las pantallas abiertas lo aplican en unos minutos.");
  const remove = async (profile: Profile) => {
    const restore = profile.builtin;
    const ok = await confirmDialog({
      title: restore ? `Restaurar «${profile.name}»` : `Borrar «${profile.name}»`,
      message: restore ? "Vuelve a sus valores de fábrica." : "Esta acción no se puede deshacer.",
      confirmLabel: restore ? "Restaurar" : "Borrar",
    });
    if (ok) await run(async () => { await voiceApi.deleteProfile(profile.id); setEditing(null); await load(); });
  };
  const assign = () => run(async () => {
    const profile = profileOf(assignProfileId)!;
    // se lee justo antes de guardar, para no pisar otros cambios
    const config = await voiceApi.stationConfig(assignStation as number);
    const map = assignProfile(JSON.parse(config.tts_voice_map || "{}"), profile);
    await voiceApi.saveStationVoices(assignStation as number, map);
    setStationMap(map);
  }, "Voz asignada a la estación.");

  const voiceSelect = (value: string, onChange: (v: string) => void) => (
    <select className={field} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Voz">
      <optgroup label="Perfiles de megafonía">
        {profiles.flatMap((p) => VOICE_LANGS.filter((l) => p.voices[l.id]).map((l) => <option key={`${p.id}.${l.id}`} value={`${p.id}.${l.id}`}>{p.name} · {l.label}</option>))}
      </optgroup>
      <optgroup label="Voces sin efectos">
        {catalog?.voices.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.lang}</option>)}
      </optgroup>
    </select>
  );

  const h = status?.health;
  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <section className={card} aria-label="Estado del servicio de voz">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-sm">
          {[
            ["Servicio", h ? (h.status === "ok" ? "Disponible" : "Con problemas") : "…"],
            ["Memoria", h ? `${Math.round(h.memory_mb)} MB` : "…"],
            ["Cola", h ? `${h.queue} / ${h.queue_max}` : "…"],
            ["Latencia media", h?.latency_ms != null ? `${h.latency_ms} ms` : "sin datos"],
            ["Caché", status?.cache ? `${status.cache.files} audios · ${(status.cache.bytes / 1048576).toFixed(1)} MB` : "…"],
          ].map(([k, v]) => <div key={k}><span className={label}>{k}</span><span className="font-semibold text-slate-900">{v}</span></div>)}
        </div>
        <div className="flex gap-2">
          <button className={secondary} onClick={() => void load()}>Actualizar</button>
          {platform && <button className={secondary} disabled={busy} onClick={() => run(async () => { await voiceApi.clearCache(); await load(); }, "Caché vaciada.")}>Vaciar caché</button>}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-slate-900">Prueba de voz</h2>
        <div><span className={label}>Voz e idioma</span>{voiceSelect(voice, (v) => { setVoice(v); setEffects(null); setSample(null); })}</div>
        <div>
          <label className={label} htmlFor="vs-text">Texto</label>
          <textarea id="vs-text" className={field} rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Efectos {effects ? "(cambiados)" : "(los del perfil)"}</summary>
          <div className="pt-3 space-y-2">
            <EffectControls value={effects ?? profileOf(voice)?.effects ?? { ...emptyProfile().effects, compression: false }} onChange={setEffects} />
            {effects && <button className={secondary} onClick={() => setEffects(null)}>Volver a los del perfil</button>}
          </div>
        </details>
        <button className={primary} disabled={busy || !canEdit || !text.trim()} onClick={listen}>Generar y escuchar</button>
        {!canEdit && <p className="text-xs text-slate-500">Tu rol es de solo lectura.</p>}
        {sample && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Player id={sample.id} title="Procesado" />
            <Player id={sample.raw_id} title="Original, sin efectos" />
            <p className="text-xs text-slate-500">{sample.cached ? "Desde la caché" : "Generado"} en {sample.latency_ms} ms. Voz sintética.</p>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-slate-900">Anuncio ferroviario</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label><span className={label}>Tipo</span>
            <select className={field} value={template} onChange={(e) => setTemplate(e.target.value)}>{TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
          <label><span className={label}>Perfil</span>
            <select className={field} value={announceProfile} onChange={(e) => setAnnounceProfile(e.target.value)}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </label>
          <label><span className={label}>Estación</span>
            <select className={field} value={stationId} onChange={(e) => setStationId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Sin estación</option>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {TEMPLATES.find((t) => t.id === template)!.fields.map((k) => (
            <label key={k}><span className={label}>{FIELD_LABEL[k]}</span>
              <input className={field} value={variables[k] ?? ""} onChange={(e) => setVariables({ ...variables, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className={label}>Idiomas, en este orden</legend>
          {[["es", "Castellano"], ["va", "Valenciano (voz catalana)"], ["en", "Inglés"]].map(([id, name]) => (
            <label key={id} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={languages.includes(id)} onChange={(e) => setLanguages(["es", "va", "en"].filter((x) => (x === id ? e.target.checked : languages.includes(x))))} /> {name}
            </label>
          ))}
        </fieldset>
        <button className={primary} disabled={busy || !canEdit || !languages.length || !profiles.length} onClick={announce}>Generar anuncio</button>
        {announcement && (
          <div className="space-y-2">
            <Player key={announcement.id} id={announcement.id} title="Anuncio completo" />
            <ul className="text-sm text-slate-700 list-disc pl-5">{announcement.parts.map((p) => <li key={p.id}>{p.text}</li>)}</ul>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-slate-900">Voz por estación</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className={label}>Estación</span>
            <select className={field} value={assignStation} onChange={(e) => setAssignStation(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Elige una estación</option>{stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label><span className={label}>Perfil</span>
            <select className={field} value={assignProfileId} onChange={(e) => setAssignProfileId(e.target.value)}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </label>
        </div>
        {assignStation !== "" && (
          <p className="text-sm text-slate-600">
            Ahora: {Object.entries(stationMap).filter(([, v]) => v).map(([lang, v]) => `${lang}: ${profileOf(v.replace("piper:", ""))?.name ?? v.replace("piper:", "")}`).join(" · ") || "voz automática"}
          </p>
        )}
        <button className={primary} disabled={busy || !canEdit || assignStation === "" || !profileOf(assignProfileId) || Boolean(profileOf(assignProfileId)?.clone && !profileOf(assignProfileId)?.public)} onClick={assign}>Usar en esta estación</button>
      </section>

      {platform && <CloneCard busy={busy} onClone={cloneVoice} />}

      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Perfiles de megafonía</h2>
          {platform && <button className={secondary} onClick={() => edit({ ...emptyProfile(), voices: { es: catalog?.voices.find((v) => v.lang.startsWith("es"))?.id } }, true)}>Nuevo perfil</button>}
        </div>
        <ul className="divide-y divide-slate-200">
          {profiles.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div><div className="text-sm font-semibold text-slate-900">{p.name}{p.clone ? (p.public ? " · voz clonada" : " · voz clonada, solo en Voice Studio") : p.own_voice ? " · voz propia" : ""}</div><div className="text-xs text-slate-500">{p.description}</div></div>
              {platform && <button className={secondary} onClick={() => edit(p)}>Editar</button>}
            </li>
          ))}
        </ul>
        {!platform && <p className="text-xs text-slate-500">Solo un administrador de plataforma puede crear o cambiar perfiles.</p>}
        {editing && (
          <form className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={label}>Nombre</span><input className={field} required maxLength={60} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <label><span className={label}>Identificador</span><input className={field} required pattern="[a-z0-9][a-z0-9\-]{1,39}" disabled={!isNew} value={editing.id} onChange={(e) => setEditing({ ...editing, id: e.target.value })} /></label>
              {editing.clone && <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" checked={Boolean(editing.public)} onChange={(e) => setEditing({ ...editing, public: e.target.checked })} />Permitir su uso en las pantallas (son públicas)</label>}
              <label className="sm:col-span-2"><span className={label}>Descripción</span><input className={field} maxLength={200} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
              {VOICE_LANGS.map((l) => (
                <label key={l.id}><span className={label}>{l.label}</span>
                  <select className={field} value={editing.voices[l.id] ?? ""} onChange={(e) => {
                    const voices = { ...editing.voices, [l.id]: e.target.value };
                    if (!e.target.value) delete voices[l.id];
                    setEditing({ ...editing, voices });
                  }}>
                    <option value="">Sin voz</option>
                    {catalog?.voices.filter((v) => v.lang.startsWith(l.id)).map((v) => <option key={v.id} value={v.id}>{v.name} · {v.lang}</option>)}
                  </select>
                </label>
              ))}
              {([["speed", "Velocidad", 0.5, 1.8, 0.02], ["sentence_pause", "Pausa entre frases (s)", 0, 2, 0.05], ["pitch", "Tono (semitonos)", -4, 4, 0.5], ["volume_db", "Volumen (dB)", -12, 12, 1]] as const).map(([key, name, min, max, step]) => (
                <label key={key} className="text-sm text-slate-700">{name}: {editing[key]}
                  <input type="range" className="w-full" min={min} max={max} step={step} value={editing[key]} onChange={(e) => setEditing({ ...editing, [key]: Number(e.target.value) })} />
                </label>
              ))}
            </div>
            <EffectControls value={editing.effects} onChange={(next) => setEditing({ ...editing, effects: next })} />
            <label className="block"><span className={label}>Pronunciaciones (una por línea: palabra = cómo se dice)</span>
              <textarea className={field} rows={3} value={pronunciations} onChange={(e) => setPronunciations(e.target.value)} />
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={editing.own_voice} onChange={(e) => setEditing({ ...editing, own_voice: e.target.checked, consent: e.target.checked ? editing.consent ?? { speaker: "", granted: false, granted_on: new Date().toISOString().slice(0, 10), reference: "" } : null })} />
              Usa un modelo Piper entrenado con la voz de una persona (propia o autorizada)
            </label>
            {editing.own_voice && editing.consent && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className={label}>Persona que presta la voz</span><input className={field} required value={editing.consent.speaker} onChange={(e) => setEditing({ ...editing, consent: { ...editing.consent!, speaker: e.target.value } })} /></label>
                <label><span className={label}>Fecha de la autorización</span><input type="date" className={field} required value={editing.consent.granted_on} onChange={(e) => setEditing({ ...editing, consent: { ...editing.consent!, granted_on: e.target.value } })} /></label>
                <label className="sm:col-span-2"><span className={label}>Dónde consta (documento, correo…)</span><input className={field} value={editing.consent.reference} onChange={(e) => setEditing({ ...editing, consent: { ...editing.consent!, reference: e.target.value } })} /></label>
                <label className="sm:col-span-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" required checked={editing.consent.granted} onChange={(e) => setEditing({ ...editing, consent: { ...editing.consent!, granted: e.target.checked } })} /> Tengo su consentimiento expreso para sintetizar su voz</label>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primary} disabled={busy || !Object.keys(editing.voices).length}>Guardar</button>
              <button type="button" className={secondary} onClick={() => setEditing(null)}>Cancelar</button>
              {!isNew && <button type="button" className={secondary} disabled={busy} onClick={() => void remove(editing)}>{editing.builtin ? "Restaurar de fábrica" : "Borrar"}</button>}
            </div>
          </form>
        )}
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-slate-900">Historial de anuncios</h2>
        <p className="text-xs text-slate-500">Los generados aquí. La megafonía automática de las pantallas no se registra.</p>
        {!history.length && <p className="text-sm text-slate-500">Todavía no hay ninguno.</p>}
        <ul className="divide-y divide-slate-200">
          {history.map((entry) => (
            <li key={entry.id} className="space-y-2 py-3">
              <p className="text-sm text-slate-800">{entry.text}</p>
              <p className="text-xs text-slate-500">{new Date(`${entry.created_at.replace(" ", "T")}Z`).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })} · {profileOf(entry.voice)?.name ?? entry.voice} · {entry.station_name ?? "sin estación"}</p>
              <audio controls preload="none" src={audioUrl(entry.audio_id)} className="w-full sm:w-96" aria-label="Escuchar anuncio" />
              {canEdit && <button className={secondary} disabled={busy} onClick={() => void regenerate(entry)}>Volver a generar</button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
