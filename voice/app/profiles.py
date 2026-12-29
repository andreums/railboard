"""Perfiles de megafonía: parámetros de una voz sintética y, si es clonada, a qué timbre se convierte."""
import json
import re
import threading
from datetime import date
from typing import Optional

from pydantic import BaseModel, Field, field_validator, model_validator

LANGUAGES = ("es", "ca", "en")  # «ca» sirve también para valenciano: Piper no tiene voz valenciana
DEFAULT_VOICES = {"es": "es_ES-davefx-medium", "ca": "ca_ES-upc_ona-medium", "en": "en_GB-cori-medium"}


class Effects(BaseModel):
    station_speaker: bool = False
    reverb: float = Field(0.0, ge=0, le=1)
    compression: bool = False
    equalizer: bool = False
    distortion: float = Field(0.0, ge=0, le=1)
    band_filter: Optional[tuple[int, int]] = None
    chime: bool = False
    normalize: bool = True

    @field_validator("band_filter")
    @classmethod
    def band(cls, value):
        if value and not 20 <= value[0] < value[1] <= 11000:
            raise ValueError("band_filter debe ser [grave, agudo] entre 20 y 11000 Hz")
        return value


class Consent(BaseModel):
    """Obligatorio para una voz propia: quién la presta y que lo ha autorizado expresamente."""
    speaker: str = Field(min_length=2, max_length=80)
    granted: bool
    granted_on: date
    reference: str = Field("", max_length=200)

    @field_validator("granted")
    @classmethod
    def must_grant(cls, value):
        if not value:
            raise ValueError("Sin consentimiento expreso no se puede usar una voz propia")
        return value


class ProfileData(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: str = Field("", max_length=200)
    voices: dict[str, str] = Field(default_factory=lambda: dict(DEFAULT_VOICES))
    speed: float = Field(1.0, ge=0.5, le=1.8)
    sentence_pause: float = Field(0.3, ge=0, le=2)
    volume_db: float = Field(0.0, ge=-12, le=12)
    pitch: float = Field(0.0, ge=-4, le=4)
    pronunciations: dict[str, str] = Field(default_factory=dict)
    effects: Effects = Field(default_factory=Effects)
    own_voice: bool = False
    consent: Optional[Consent] = None
    # Voces clonadas. Los fija el servidor al clonar; una edición no los puede cambiar.
    clone: Optional[str] = None
    organization: Optional[int] = None
    public: bool = Field(False, description="Una voz clonada solo se ofrece a las pantallas si es pública")

    @field_validator("voices")
    @classmethod
    def known_languages(cls, value):
        if not value or any(lang not in LANGUAGES for lang in value):
            raise ValueError(f"voices admite los idiomas {', '.join(LANGUAGES)}")
        return value

    @field_validator("pronunciations")
    @classmethod
    def bounded(cls, value):
        if len(value) > 100 or any(not k or len(k) > 60 or len(v) > 100 for k, v in value.items()):
            raise ValueError("Demasiadas pronunciaciones o demasiado largas")
        return value

    @model_validator(mode="after")
    def consent_for_own_voice(self):
        if self.own_voice and not self.consent:
            raise ValueError("Una voz propia exige el registro de consentimiento")
        return self


class ProfileCreate(ProfileData):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{1,39}$")


class Profile(ProfileCreate):
    builtin: bool = False
    revision: int = 1


def _builtin(id, name, description, **kw):
    return Profile(id=id, name=name, description=description, builtin=True, **kw)


BUILTINS = [
    _builtin("clasica", "Megafonía clásica", "Bocina de estación con algo de eco", speed=0.94, sentence_pause=0.45,
             effects=Effects(station_speaker=True, reverb=0.35, compression=True, band_filter=(280, 4200), chime=True)),
    _builtin("moderna", "Estación moderna", "Limpia y clara", sentence_pause=0.3,
             effects=Effects(equalizer=True, compression=True, reverb=0.12, chime=True)),
    _builtin("cercanias", "Cercanías", "Ágil y directa", speed=1.08, sentence_pause=0.2,
             effects=Effects(station_speaker=True, compression=True, band_filter=(220, 5200))),
    _builtin("larga-distancia", "Larga distancia", "Pausada y serena", speed=0.92, sentence_pause=0.55,
             effects=Effects(equalizer=True, compression=True, reverb=0.2, chime=True)),
    _builtin("historica", "Estación histórica", "Altavoz analógico antiguo", speed=0.9, sentence_pause=0.6, pitch=-1.0,
             effects=Effects(station_speaker=True, reverb=0.35, distortion=0.25, band_filter=(380, 3200), chime=True)),
]


def apply_pronunciations(text, table):
    for word, spoken in sorted(table.items(), key=lambda kv: -len(kv[0])):
        text = re.sub(rf"(?<!\w){re.escape(word)}(?!\w)", lambda _: spoken, text, flags=re.IGNORECASE)
    return text


class ProfileStore:
    """Los perfiles de serie viven en el código; lo que se cambia o crea, en profiles.json."""

    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()

    def _saved(self):
        try:
            return {p["id"]: Profile(**p) for p in json.loads(self.path.read_text(encoding="utf-8"))}
        except (OSError, ValueError):
            return {}

    def _write(self, saved):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temp = self.path.with_suffix(".tmp")
        temp.write_text(json.dumps([p.model_dump(mode="json") for p in saved.values()], ensure_ascii=False, indent=2), encoding="utf-8")
        temp.replace(self.path)

    def all(self):
        return list({**{p.id: p for p in BUILTINS}, **self._saved()}.values())

    def get(self, profile_id):
        return next((p for p in self.all() if p.id == profile_id), None)

    def create(self, data):
        with self.lock:
            if self.get(data.id):
                return None
            saved = self._saved()
            saved[data.id] = Profile(**data.model_dump(), builtin=False)
            self._write(saved)
            return saved[data.id]

    def update(self, profile_id, data):
        with self.lock:
            current = self.get(profile_id)
            if not current:
                return None
            saved = self._saved()
            values = data.model_dump()
            if current.clone:
                values.update(clone=current.clone, organization=current.organization, own_voice=True, consent=current.consent)
            else:
                values.update(clone=None, organization=None)
            saved[profile_id] = Profile(**values, id=profile_id, builtin=current.builtin, revision=current.revision + 1)
            self._write(saved)
            return saved[profile_id]

    def delete(self, profile_id):
        """Borra un perfil propio; en uno de serie, deshace los cambios."""
        with self.lock:
            saved = self._saved()
            current = self.get(profile_id)
            if not current:
                return None
            saved.pop(profile_id, None)
            self._write(saved)
            return "restored" if current.builtin else "deleted"
