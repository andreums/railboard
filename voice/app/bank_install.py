"""Da de alta (o actualiza) el perfil que usa un banco ya copiado en el volumen.

    python -m app.bank_install colmenar --title "Megafonía" --speaker "Nombre" --consent [--public] [--organization 1]
"""
import argparse
from datetime import date

from . import bank
from .config import Settings
from .profiles import ProfileCreate, ProfileStore


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--title", required=True)
    parser.add_argument("--speaker", required=True, help="quién pone la voz")
    parser.add_argument("--consent", action="store_true", help="esa persona lo ha autorizado expresamente")
    parser.add_argument("--public", action="store_true", help="se puede usar en las pantallas")
    parser.add_argument("--organization", type=int)
    args = parser.parse_args(argv)
    if not args.consent:
        parser.error("sin consentimiento expreso no se puede usar una voz")
    settings = Settings()
    directory = settings.data_dir / "banks" / args.name
    fields = ProfileCreate(id=f"banco-{args.name}", name=args.title, description="Locuciones pregeneradas", own_voice=True,
                           consent={"speaker": args.speaker, "granted": True, "granted_on": date.today()},
                           clone=f"{bank.PREFIX}{args.name}:{bank.revision(directory)}", organization=args.organization, public=args.public)
    language = bank.load(directory).language
    language = "ca" if language == "va" else language  # no hay voz base en valenciano
    fields.voices = {language: fields.voices[language]}
    store = ProfileStore(settings.data_dir / "profiles.json")
    if store.get(fields.id):  # actualizar: se sustituye entero
        store.delete(fields.id)
    store.create(fields)
    print("perfil", fields.id)


if __name__ == "__main__":
    main()
