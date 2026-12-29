/** API de Voice Studio y utilidades puras de la sección. */
import { API_URL, authHeaders, adminSession, AUTH_REQUIRED_EVENT } from "./api";

export type VoiceLang = "es" | "ca" | "en";
export const VOICE_LANGS: { id: VoiceLang; label: string }[] = [
  { id: "es", label: "Castellano" },
  { id: "ca", label: "Valenciano / catalán (voz catalana)" },
  { id: "en", label: "Inglés" },
];

export type Effects = {
  station_speaker: boolean; reverb: number; compression: boolean; equalizer: boolean;
  distortion: number; band_filter: [number, number] | null; chime: boolean; normalize: boolean;
};
export type Consent = { speaker: string; granted: boolean; granted_on: string; reference: string };
export type Profile = {
  id: string; name: string; description: string; voices: Partial<Record<VoiceLang, string>>;
  speed: number; sentence_pause: number; volume_db: number; pitch: number;
  pronunciations: Record<string, string>; effects: Effects; own_voice: boolean; consent?: Consent | null;
  builtin?: boolean; revision?: number;
  /** Huella del timbre en las voces clonadas; `public` permite usarla en las pantallas. */
  clone?: string | null; public?: boolean;
};
export type BaseVoice = { id: string; name: string; lang: string };
export type Catalog = { voices: BaseVoice[]; profiles: Profile[] };
export type Synthesis = { id: string; raw_id: string; latency_ms: number; cached: boolean; text: string };
export type Announcement = { id: string; latency_ms: number; parts: Synthesis[] };
export type VoiceStatus = {
  enabled: boolean;
  health?: { status: string; voices: number; memory_mb: number; queue: number; queue_max: number; latency_ms: number | null; model_loaded: boolean };
  cache?: { files: number; bytes: number; max_bytes: number; hits: number; misses: number };
};
export type HistoryEntry = {
  id: number; voice: string; languages: string; text: string; parts: { language: string; text: string }[];
  audio_id: string; created_by: string | null; created_at: string; station_name: string | null;
};

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch(`${API_URL}/admin${path}`, {
    method,
    headers: { ...(form ? {} : { "Content-Type": "application/json" }), ...authHeaders() },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) {
    adminSession.clear();
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `HTTP ${r.status}`);
  return r.json();
}

export const voiceApi = {
  status: () => request<VoiceStatus>("/voice/status"),
  catalog: () => request<Catalog>("/voice/catalog"),
  preview: (body: { text: string; voice: string; effects?: Partial<Effects>; chime?: boolean }) => request<Synthesis>("/voice/preview", "POST", body),
  announce: (body: { voice: string; languages: string[]; template?: string; variables?: Record<string, string>; texts?: Record<string, string>; station_id?: number }) =>
    request<Announcement>("/voice/announcements", "POST", body),
  history: () => request<HistoryEntry[]>("/voice/history"),
  cloneVoice: (input: { file: File; name: string; speaker: string; consent: boolean; public: boolean }) => {
    const form = new FormData();
    form.append("name", input.name);
    form.append("speaker", input.speaker);
    form.append("consent", String(input.consent));
    form.append("public", String(input.public));
    form.append("sample", input.file);
    return request<Profile>("/voice/clone", "POST", form);
  },
  createProfile: (p: Profile) => request<Profile>("/voice/profiles", "POST", p),
  updateProfile: (p: Profile) => request<Profile>(`/voice/profiles/${p.id}`, "PUT", p),
  deleteProfile: (id: string) => request<{ result: string }>(`/voice/profiles/${id}`, "DELETE"),
  clearCache: () => request<{ removed: number }>("/voice/cache", "DELETE"),
  stationConfig: (id: number) => request<{ tts_voice_map?: string }>(`/stations/${id}/config`),
  saveStationVoices: (id: number, map: Record<string, string>) => request(`/stations/${id}/config`, "PUT", { tts_voice_map: JSON.stringify(map) }),
};

export const audioUrl = (id: string) => `${API_URL}/admin/voice/audio/${id}`;

export const emptyProfile = (): Profile => ({
  id: "", name: "", description: "", voices: {}, speed: 1, sentence_pause: 0.3, volume_db: 0, pitch: 0, pronunciations: {},
  effects: { station_speaker: false, reverb: 0, compression: true, equalizer: false, distortion: 0, band_filter: null, chime: false, normalize: true },
  own_voice: false, consent: null,
});

/** «AVE = a uve e» por línea ↔ objeto. */
export const parsePronunciations = (text: string) =>
  Object.fromEntries(
    text.split("\n").map((line) => line.split("=")).filter((p) => p.length === 2 && p[0].trim()).map(([k, v]) => [k.trim(), v.trim()]),
  );
export const formatPronunciations = (table: Record<string, string>) => Object.entries(table).map(([k, v]) => `${k} = ${v}`).join("\n");

/**
 * Voz de un perfil en cada idioma de una estación, sin tocar los idiomas que el perfil no cubre.
 * El valenciano usa la voz catalana.
 */
export function assignProfile(current: Record<string, string>, profile: Pick<Profile, "id" | "voices">) {
  const next = { ...current };
  for (const lang of Object.keys(profile.voices) as VoiceLang[]) {
    next[lang] = `piper:${profile.id}.${lang}`;
    if (lang === "ca") next.va = next[lang];
  }
  return next;
}
