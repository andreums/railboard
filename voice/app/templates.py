"""Plantillas de anuncio para quien use el servicio solo.

RailBoard NO usa estas: redacta sus anuncios con sus plantillas editables
(frontend/src/lib/tts.ts) y envía el texto ya hecho.
"""
import re

TEMPLATES = {
    "arrival": {
        "es": "Atención. El tren {service} con destino a {destination} va a efectuar su entrada por la vía {platform}.",
        "va": "Atenció. El tren {service} amb destinació a {destination} efectuarà la seua entrada per la via {platform}.",
        "ca": "Atenció. El tren {service} amb destinació a {destination} efectuarà la seva entrada per la via {platform}.",
        "en": "Attention please. The {service} train to {destination} is now arriving at platform {platform}.",
    },
    "departure": {
        "es": "Atención. El tren {service} con destino a {destination} va a efectuar su salida por la vía {platform}.",
        "va": "Atenció. El tren {service} amb destinació a {destination} efectuarà la seua eixida per la via {platform}.",
        "ca": "Atenció. El tren {service} amb destinació a {destination} efectuarà la seva sortida per la via {platform}.",
        "en": "Attention please. The {service} train to {destination} is about to depart from platform {platform}.",
    },
    "platform_change": {
        "es": "Atención. Cambio de vía. El tren {service} con destino a {destination} saldrá por la vía {platform}.",
        "va": "Atenció. Canvi de via. El tren {service} amb destinació a {destination} eixirà per la via {platform}.",
        "ca": "Atenció. Canvi de via. El tren {service} amb destinació a {destination} sortirà per la via {platform}.",
        "en": "Attention please. Platform change. The {service} train to {destination} will depart from platform {platform}.",
    },
    "delay": {
        "es": "Atención. El tren {service} con destino a {destination} circula con un retraso aproximado de {delay} minutos.",
        "va": "Atenció. El tren {service} amb destinació a {destination} circula amb un retard aproximat de {delay} minuts.",
        "ca": "Atenció. El tren {service} amb destinació a {destination} circula amb un retard aproximat de {delay} minuts.",
        "en": "Attention please. The {service} train to {destination} is running approximately {delay} minutes late.",
    },
    "cancellation": {
        "es": "Atención. El tren {service} con destino a {destination} ha sido cancelado. Disculpen las molestias.",
        "va": "Atenció. El tren {service} amb destinació a {destination} ha sigut cancel·lat. Disculpen les molèsties.",
        "ca": "Atenció. El tren {service} amb destinació a {destination} ha estat cancel·lat. Disculpin les molèsties.",
        "en": "Attention please. The {service} train to {destination} has been cancelled. We apologise for the inconvenience.",
    },
    "non_stop": {
        "es": "Atención. Tren sin parada por la vía {platform}. Manténganse alejados del borde del andén.",
        "va": "Atenció. Tren sense parada per la via {platform}. Mantinguen-se allunyats de la vora de l'andana.",
        "ca": "Atenció. Tren sense parada per la via {platform}. Mantingueu-vos allunyats de la vora de l'andana.",
        "en": "Attention please. A train is passing through platform {platform} without stopping. Stand clear of the platform edge.",
    },
    "last_call": {
        "es": "Último aviso para los viajeros del tren {service} con destino a {destination}, situado en la vía {platform}.",
        "va": "Últim avís per als viatgers del tren {service} amb destinació a {destination}, situat en la via {platform}.",
        "ca": "Últim avís per als viatgers del tren {service} amb destinació a {destination}, situat a la via {platform}.",
        "en": "Last call for passengers on the {service} train to {destination} at platform {platform}.",
    },
    "connections": {
        "es": "Atención. Correspondencias en esta estación: {connections}.",
        "va": "Atenció. Correspondències en esta estació: {connections}.",
        "ca": "Atenció. Correspondències en aquesta estació: {connections}.",
        "en": "Attention please. Connections at this station: {connections}.",
    },
    "final_station": {
        "es": "Estación de destino, {destination}. Final de trayecto. Por favor, no olviden sus objetos personales.",
        "va": "Estació de destinació, {destination}. Final de trajecte. Per favor, no obliden els seus objectes personals.",
        "ca": "Estació de destinació, {destination}. Final de trajecte. Si us plau, no oblideu els vostres objectes personals.",
        "en": "This is {destination}, our final station. Please remember to take all your belongings.",
    },
    "intermediate_stops": {
        "es": "El tren {service} con destino a {destination} efectuará parada en {stops}.",
        "va": "El tren {service} amb destinació a {destination} efectuarà parada en {stops}.",
        "ca": "El tren {service} amb destinació a {destination} efectuarà parada a {stops}.",
        "en": "The {service} train to {destination} calls at {stops}.",
    },
}
CONJUNCTION = {"es": " y ", "va": " i ", "ca": " i ", "en": " and "}


def render(template, language, variables):
    """Rellena la plantilla; si falta un dato devuelve ValueError (mejor que un anuncio a medias)."""
    by_language = TEMPLATES.get(template)
    if not by_language:
        raise ValueError(f"Plantilla desconocida: {template}")
    if language not in by_language:
        raise ValueError(f"Idioma no disponible: {language}")

    def value(match):
        item = variables.get(match.group(1))
        if isinstance(item, list):
            item = [str(x) for x in item if str(x).strip()]
            item = (", ".join(item[:-1]) + CONJUNCTION[language] + item[-1]) if len(item) > 1 else "".join(item)
        if item is None or not str(item).strip():
            raise ValueError(f"Falta el dato «{match.group(1)}»")
        return str(item).strip()

    return re.sub(r"\{(\w+)\}", value, by_language[language])
