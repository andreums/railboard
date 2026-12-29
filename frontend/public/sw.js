const CACHE = "railboard-v4";
// Frases de megafonía generadas por el servidor (Piper): una misma frase suena igual siempre,
// así que se guardan para que la megafonía siga sonando sin conexión.
const TTS_CACHE = "railboard-tts-v2";
const TTS_MAX_ENTRIES = 300;
const TTS_PATH = /^\/admin\/tts\/speak$/;
// Cache-first solo para recursos inmutables: build con hash (/assets/…) y fuentes.
// El resto (CSS/JS sin hash, imágenes subidas, HTML) va por red primero para
// no servir nunca versiones antiguas.
const IMMUTABLE_ASSETS = /^\/(assets\/.+|fonts\/.+\.(woff2?|ttf|eot))$/;
const API_PATHS = /^\/(admin|api)\//;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(["/", "/manifest.json", "/fonts/fonts.css"])
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && k !== TTS_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  // Solo lecturas: las escrituras van siempre a la red sin pasar por la caché.
  if (request.method !== "GET") return;
  // Voz del servidor: pública y determinista, se sirve de caché y se actualiza en segundo plano.
  if (TTS_PATH.test(url.pathname) && !request.headers.has("Authorization")) {
    event.respondWith(ttsCacheFirst(request));
    return;
  }
  // Nunca guardar respuestas autenticadas ni del panel de administración.
  if (request.headers.has("Authorization") || url.pathname.startsWith("/admin/")) return;

  if (IMMUTABLE_ASSETS.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (API_PATHS.test(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname === "/" || url.pathname === "") {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});

async function ttsCacheFirst(request) {
  const cache = await caches.open(TTS_CACHE);
  // Los elementos <audio> piden rangos de bytes (Range); la caché guarda la respuesta completa.
  const key = new Request(request.url);
  const cached = await cache.match(key);
  if (cached) return withRange(request, cached);
  try {
    const response = await fetch(key);
    if (response.ok && response.status === 200) {
      cache.put(key, response.clone());
      pruneTts(cache);
      return withRange(request, response);
    }
    return response;
  } catch {
    return new Response("Offline", { status: 503 });
  }
}

// Safari e iOS piden el audio por rangos y no aceptan un 200 como respuesta: se recorta aquí.
async function withRange(request, response) {
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (!match) return response;
  const body = await response.arrayBuffer();
  const start = Number(match[1]);
  const end = Math.min(match[2] ? Number(match[2]) : body.byteLength - 1, body.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${body.byteLength}` } });
  const headers = new Headers(response.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${body.byteLength}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

// Evita que la caché de voz crezca sin límite: borra las más antiguas.
async function pruneTts(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - TTS_MAX_ENTRIES))) await cache.delete(k);
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response("Offline", { status: 503 });
  }
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (request.method === "GET" && (response.ok || response.type === "opaqueredirect")) {
      const cache = await caches.open(CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const fallback = await caches.match("/");
      if (fallback) return fallback;
    }
    return new Response(JSON.stringify({ error: "Offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}
