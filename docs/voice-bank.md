# Bancos de locuciones

Megafonía con una voz propia sin generar nada en el servidor: los avisos se montan uniendo trozos ya grabados,
como en una estación. Si un aviso no está cubierto entero, lo dice la voz de Piper y el texto se apunta en
`faltan.txt`. Un banco por idioma (castellano, catalán o valenciano). Usa únicamente voces con permiso expreso de quien habla.

## 1. Preparar la voz (en tu equipo)
Carpeta fuera del repositorio con:
- `referencia.wav`: 20–30 s de una sola persona, sin música.
- `referencia.txt`: lo que dice, palabra por palabra.
- `catalogo.json`: `node scripts/voice-bank/catalog.mjs --url https://tu-railboard --out <carpeta>/catalogo.json`
  (`--places all` añade todos los lugares de la base, no solo los de tus trenes).

## 2. Generar
    scripts/voice-bank/run.sh <carpeta>
Descarga el modelo la primera vez (unos 2,5 GB). Se puede parar y relanzar. Con `--groups formulas,vias,lugares`,
`--limit 50` o `--hours 8` se hace por partes; `--used` genera solo lo que dicen hoy tus pantallas. Abre `<carpeta>/revisar.html` para oírlos: los marcados con ⚠️
duran más o menos de lo normal. Para rehacer uno, borra su WAV y relanza: probará otras semillas.
En un Mac, `caffeinate -i scripts/voice-bank/run.sh <carpeta>` evita que se duerma a mitad.

Voice Studio usa sus propias plantillas, que no están en el catálogo: ahí el perfil puede sonar con Piper aunque
en las pantallas use tu voz.

## 3. Instalar en el servidor
Copia `<carpeta>/banco/` al volumen del servicio de voz como `banks/<nombre>/` y da de alta el perfil:

    docker compose exec voice python -m app.bank_install <nombre> --title "Megafonía" --speaker "Quien habla" --consent --public

El perfil aparece en Voice Studio y se puede asignar a las estaciones. Repite el alta tras actualizar el banco.

## Catalán y valenciano

Cada idioma es un banco aparte (su carpeta, su perfil). El catálogo se saca con `--lang ca` o `--lang va`; con `--texts textos.json` dentro de la carpeta de la voz, `run.sh --used` genera justo los trozos con los que se montan esos avisos. Qwen3-TTS no admite oficialmente el catalán: escucha una muestra antes de generar el banco entero.
