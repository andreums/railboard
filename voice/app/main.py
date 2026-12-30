"""API de railboard-voice. Solo para la red interna: el control de acceso lo pone el backend de RailBoard."""
import os
import resource
import secrets
import shutil
import threading
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import date
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, ValidationError

from . import audio, bank, templates
from .cache import AudioCache
from .cloning import MAX_BYTES, VERSION as CLONE_VERSION, Cloner
from .config import Settings
from .engines import ENGINES, EngineError
from .profiles import ProfileCreate, ProfileData, ProfileStore, apply_pronunciations

PIPELINE = 1  # súbelo si cambia el procesado, para no servir audio antiguo de la caché


class SynthesizeIn(BaseModel):
    text: str
    voice: str = Field(description="Id de voz (es_ES-davefx-medium), de perfil con idioma (clasica.es) o de perfil con `language`")
    language: Optional[str] = Field(None, description="es, ca, va o en; solo si `voice` es un perfil sin idioma")
    effects: Optional[dict] = Field(None, description="Sustituye efectos del perfil solo en esta petición")
    speed: Optional[float] = Field(None, ge=0.5, le=1.8)
    pitch: Optional[float] = Field(None, ge=-4, le=4)
    chime: Optional[bool] = Field(None, description="Fuerza o quita la señal previa")


class AudioOut(BaseModel):
    id: str
    raw_id: str = Field(description="Audio de Piper sin procesar; igual a `id` si no hay efectos")
    url: str
    cached: bool
    latency_ms: int
    voice: str
    text: str


class AnnouncementIn(BaseModel):
    voice: str
    languages: list[str] = Field(default=["es"], min_length=1, max_length=4)
    template: Optional[str] = None
    variables: dict = Field(default_factory=dict)
    texts: Optional[dict[str, str]] = Field(None, description="Texto ya redactado por idioma, en lugar de `template`")


class AnnouncementOut(BaseModel):
    id: str = Field(description="Todos los idiomas seguidos, en un solo audio")
    url: str
    parts: list[AudioOut]
    latency_ms: int


class Service:
    def __init__(self, settings):
        self.settings = settings
        self.engine = ENGINES[settings.engine](settings)
        self.cache = AudioCache(settings.data_dir / "voice-cache", settings.cache_max_mb)
        self.profiles = ProfileStore(settings.data_dir / "profiles.json")
        self.cloner = Cloner(settings)
        self.pending = 0
        self.pending_lock = threading.Lock()
        self.latencies = deque(maxlen=100)

    def resolve(self, voice, language):
        """voice → (id de voz base, perfil o None)."""
        installed = {v["id"]: v for v in self.engine.voices()}
        if voice in installed:
            return installed[voice], None
        profile_id, _, suffix = voice.partition(".")
        profile = self.profiles.get(profile_id)
        if not profile:
            raise HTTPException(404, "Voz o perfil desconocido")
        lang = suffix or language or next(iter(profile.voices))
        lang = "ca" if lang == "va" else lang
        model = installed.get(profile.voices.get(lang, ""))
        if not model:
            raise HTTPException(404, f"El perfil «{profile.name}» no tiene una voz instalada para «{lang}»")
        return model, profile

    def synthesize(self, req: SynthesizeIn) -> AudioOut:
        started = time.perf_counter()
        text = " ".join(req.text.split())
        if not text:
            raise HTTPException(400, "Texto vacío")
        if len(text) > self.settings.max_chars:
            raise HTTPException(400, f"Texto demasiado largo (máx. {self.settings.max_chars} caracteres)")
        model, profile = self.resolve(req.voice, req.language)
        asked = req.language or (req.voice.partition(".")[2] if profile else "")
        if asked:
            wanted, got = ("ca" if asked == "va" else asked), model["lang"].split("-")[0]
            if wanted != got:
                raise HTTPException(400, f"La voz «{model['id']}» no habla «{asked}»")
        effects = profile.effects.model_dump() if profile else {}
        if req.effects is not None:
            unknown = set(req.effects) - set(type(ProfileData(name="x").effects).model_fields)
            if unknown:
                raise HTTPException(400, f"Efectos desconocidos: {', '.join(sorted(unknown))}")
            # se valida con las mismas reglas que un perfil
            try:
                effects = ProfileData(name="x", effects={**effects, **req.effects}).effects.model_dump()
            except ValidationError as err:
                raise HTTPException(422, f"Efectos no válidos: {err.errors()[0]['msg']}")
        if req.chime is not None:
            effects["chime"] = req.chime
        speed = req.speed or (profile.speed if profile else 1.0)
        pitch = req.pitch if req.pitch is not None else (profile.pitch if profile else 0.0)
        volume = profile.volume_db if profile else 0.0
        spoken = apply_pronunciations(text, profile.pronunciations) if profile else text
        params = {"length_scale": round(1 / speed, 4) if speed != 1 else None,
                  "sentence_silence": profile.sentence_pause if profile else 0.25}
        clone = profile.clone if profile else None
        plan = sounds = None
        if clone and clone.startswith(bank.PREFIX):
            sounds = bank.load(self.settings.data_dir / "banks" / clone.split(":")[1])
            if model["lang"].split("-")[0] == ("ca" if sounds.language == "va" else sounds.language):
                plan = sounds.plan(spoken)
                if plan is None:  # sin cubrir: el aviso entero con la voz base
                    sounds.note_missing(spoken)
        stat = os.stat(model["path"])
        if plan:  # el audio base es el montaje: Piper no interviene
            raw_id = AudioCache.key([PIPELINE, clone, [(f.name, f.stat().st_mtime_ns, pause) for f, pause in plan]])
        else:
            raw_id = AudioCache.key([PIPELINE, "raw", spoken, model["id"], stat.st_size, int(stat.st_mtime), params])
        # Una voz base sin cambios se sirve tal cual, sin pasar por FFmpeg.
        processing = bool(profile or req.effects is not None or req.chime or pitch)
        if sounds:
            voiced_id = raw_id
        else:
            voiced_id = AudioCache.key([raw_id, "clone", clone, CLONE_VERSION]) if clone else raw_id
        audio_id = AudioCache.key([voiced_id, effects, pitch, volume]) if processing else voiced_id

        cached = self.cache.get(audio_id) is not None and self.cache.get(raw_id) is not None
        if cached:
            self.cache.hits += 1
        else:
            self.cache.misses += 1
            with self.pending_lock:
                if self.pending >= self.settings.queue_max:
                    raise HTTPException(503, "Cola de generación llena; inténtalo en unos segundos", headers={"Retry-After": "3"})
                self.pending += 1
            try:
                def raw_audio(out):
                    if plan:
                        sounds.assemble(plan, out)
                    else:
                        self.engine.synthesize(model, spoken, params, out)
                    audio.tag_synthetic(out)

                def processed_audio(out):
                    audio.process(voiced, out, effects, pitch, volume)
                    audio.tag_synthetic(out)

                raw, _ = self.cache.build(raw_id, raw_audio)
                voiced = raw
                if clone and not sounds:
                    def cloned_audio(out):
                        self.cloner.convert(profile.id, raw, out)
                        audio.tag_synthetic(out)

                    voiced, _ = self.cache.build(voiced_id, cloned_audio)
                if processing:
                    self.cache.build(audio_id, processed_audio)
            finally:
                with self.pending_lock:
                    self.pending -= 1
        latency = int((time.perf_counter() - started) * 1000)
        if not cached:
            self.latencies.append(latency)
        return AudioOut(id=audio_id, raw_id=raw_id, url=f"/audio/{audio_id}", cached=cached, latency_ms=latency, voice=req.voice, text=text)

    def announce(self, req: AnnouncementIn) -> AnnouncementOut:
        started = time.perf_counter()
        if not req.texts and not req.template:
            raise HTTPException(400, "Indica `template` o `texts`")
        parts = []
        for i, language in enumerate(req.languages):
            try:
                text = (req.texts or {}).get(language) or (templates.render(req.template, language, req.variables) if req.template else "")
            except ValueError as err:
                raise HTTPException(400, str(err))
            voice = req.voice if "." in req.voice or not self.profiles.get(req.voice) else f"{req.voice}.{'ca' if language == 'va' else language}"
            # la señal previa suena una sola vez, antes del primer idioma
            parts.append(self.synthesize(SynthesizeIn(text=text, voice=voice, language=language, chime=None if i == 0 else False)))
        audio_id = parts[0].id
        if len(parts) > 1:
            audio_id = AudioCache.key(["join", [p.id for p in parts]])
            def joined(out):
                audio.concat([self.cache.path(p.id) for p in parts], out)
                audio.tag_synthetic(out)

            self.cache.build(audio_id, joined)
        return AnnouncementOut(id=audio_id, url=f"/audio/{audio_id}", parts=parts, latency_ms=int((time.perf_counter() - started) * 1000))


def _clone(service, data, name, speaker, public, organization):
    profile_id = f"voz-{secrets.token_hex(4)}"
    try:
        fields = ProfileCreate(id=profile_id, name=name.strip(), description="Voz clonada", own_voice=True,
                               consent={"speaker": speaker.strip(), "granted": True, "granted_on": date.today()},
                               organization=organization, public=public)
    except ValidationError as err:
        raise HTTPException(422, f"Datos no válidos: {err.errors()[0]['msg']}")
    fields.clone = service.cloner.enroll(profile_id, data)
    return service.profiles.create(fields)


def _memory_mb():
    """Memoria del contenedor (cgroup v2); fuera de Docker, la del proceso."""
    try:
        with open("/sys/fs/cgroup/memory.current") as f:
            return round(int(f.read()) / 1048576, 1)
    except OSError:
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)


def create_app(settings: Optional[Settings] = None) -> FastAPI:
    service = Service(settings or Settings())

    @asynccontextmanager
    async def lifespan(_app):
        yield
        service.engine.close()
        service.cloner.close()

    app = FastAPI(title="railboard-voice", version="1.0.0", lifespan=lifespan,
                  description="Síntesis de voz local para la megafonía de RailBoard. El audio generado es sintético.")
    app.state.service = service

    @app.exception_handler(EngineError)
    async def engine_error(_request: Request, err: EngineError):
        return JSONResponse({"detail": str(err)}, status_code=err.status)

    @app.get("/health")
    def health():
        voices = service.engine.voices()
        return {"status": "ok" if voices and shutil.which("ffmpeg") else "degraded", "engine": service.engine.name,
                "voices": len(voices), "cloning": service.cloner.available(), "ffmpeg": bool(shutil.which("ffmpeg")), "model_loaded": service.engine.loaded(),
                "memory_mb": _memory_mb(), "queue": service.pending, "queue_max": service.settings.queue_max,
                "latency_ms": int(sum(service.latencies) / len(service.latencies)) if service.latencies else None}

    @app.get("/voices")
    def voices():
        """Voces instaladas y perfiles de megafonía."""
        return {"voices": [{k: v for k, v in voice.items() if k != "path"} for voice in service.engine.voices()],
                "profiles": [p.model_dump(mode="json") for p in service.profiles.all()]}

    @app.post("/voices", status_code=201)
    def create_voice(data: ProfileCreate):
        data.clone = data.organization = None  # solo /voices/clone crea voces clonadas
        profile = service.profiles.create(data)
        if not profile:
            raise HTTPException(409, "Ya existe un perfil con ese id")
        return profile

    @app.post("/voices/clone", status_code=201)
    def clone_voice(sample: UploadFile = File(...), name: str = Form(...), speaker: str = Form(...), consent: bool = Form(False),
                    public: bool = Form(False), organization: Optional[int] = Form(None)):
        """Crea un perfil con el timbre de la muestra. Exige el consentimiento de quien habla."""
        if not consent:
            raise HTTPException(400, "Sin consentimiento expreso no se puede clonar una voz")
        return _clone(service, sample.file.read(MAX_BYTES + 1), name, speaker, public, organization)

    @app.put("/voices/{profile_id}")
    def update_voice(profile_id: str, data: ProfileData):
        profile = service.profiles.update(profile_id, data)
        if not profile:
            raise HTTPException(404, "Perfil desconocido")
        return profile

    @app.delete("/voices/{profile_id}")
    def delete_voice(profile_id: str):
        """Borra un perfil propio; uno de serie vuelve a sus valores originales."""
        profile = service.profiles.get(profile_id)
        result = service.profiles.delete(profile_id)
        if not result:
            raise HTTPException(404, "Perfil desconocido")
        if profile.clone:  # una voz retirada no debe seguir sonando desde la caché
            service.cloner.forget(profile_id)
            service.cache.clear()
        return {"result": result}

    @app.post("/synthesize", response_model=AudioOut)
    def synthesize(req: SynthesizeIn):
        return service.synthesize(req)

    @app.post("/announcements/generate", response_model=AnnouncementOut)
    def generate(req: AnnouncementIn):
        return service.announce(req)

    @app.get("/audio/{audio_id}", response_class=FileResponse)
    def get_audio(audio_id: str):
        path = service.cache.path(audio_id)
        if not path or not path.is_file():
            raise HTTPException(404, "Audio no encontrado")
        return FileResponse(path, media_type="audio/wav", headers={"X-Synthetic-Voice": "true"})

    @app.get("/cache/stats")
    def cache_stats():
        return service.cache.stats()

    @app.delete("/cache")
    def clear_cache():
        return {"removed": service.cache.clear()}

    return app
