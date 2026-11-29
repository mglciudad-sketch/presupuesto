// sw.js — Service Worker: lo que hace que la app funcione sin internet.
//
// Es un pequeño programa que el navegador guarda aparte y que se coloca EN MEDIO
// entre la app y la red. Cuando la app pide un archivo, lo intercepta y lo sirve
// desde una copia guardada en el móvil. Por eso funciona en modo avión.
//
// OJO: tus datos (movimientos, categorías) NO están aquí. Eso vive en IndexedDB.
// El service worker solo guarda el programa: HTML, CSS, JS, fuentes e iconos.

// Al cambiar este número se tira la copia vieja y se descarga todo de nuevo.
// Hay que subirlo CADA VEZ que modifiquemos algún archivo de la app, o el móvil
// seguirá enseñando la versión antigua para siempre.
const VERSION = 'presupuesto-v6';

const ARCHIVOS = [
  './',
  './index.html',
  './manifest.json',
  './css/estilos.css',
  './css/fuentes.css',
  './js/app.js',
  './js/db.js',
  './js/datos.js',
  './fonts/plex-sans-var.woff2',
  './fonts/plex-mono-400.woff2',
  './fonts/plex-mono-500.woff2',
  './fonts/plex-mono-600.woff2',
  './iconos/icono-180.png',
  './iconos/icono-192.png',
  './iconos/icono-512.png',
];

// 1. INSTALACIÓN: se descarga todo y se guarda en la caché.
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ARCHIVOS))
      .then(() => self.skipWaiting())   // no esperes: entra en vigor ya
  );
});

// 2. ACTIVACIÓN: se borran las cachés de versiones anteriores.
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres.filter((n) => n !== VERSION).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

// 3. PETICIONES: primero la copia local, y si no está, la red.
//    Esta estrategia se llama "cache first" y es la correcta aquí: los archivos
//    de la app solo cambian cuando yo subo una versión nueva, así que preguntar
//    a la red cada vez sería lento y encima fallaría sin cobertura.
self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;

  evento.respondWith(
    caches.match(evento.request).then((guardado) => {
      if (guardado) return guardado;

      return fetch(evento.request)
        .then((respuesta) => {
          // Guardamos lo que venga nuevo, por si acaso.
          if (respuesta.ok && respuesta.type === 'basic') {
            const copia = respuesta.clone();
            caches.open(VERSION).then((cache) => cache.put(evento.request, copia));
          }
          return respuesta;
        })
        .catch(() => {
          // Sin red y sin copia: si pedían una página, devolvemos la principal.
          if (evento.request.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'Sin conexión' });
        });
    })
  );
});
