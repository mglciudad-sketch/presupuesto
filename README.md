# Presupuesto · Miguel Ciudad

App de presupuesto mensual y anual para iPhone. Es una **PWA**: se instala en la
pantalla de inicio desde Safari y funciona sin conexión.

## Cómo funciona

- **Los datos viven solo en el móvil** (IndexedDB del navegador). No hay servidor,
  no hay cuenta, no hay nube. Nadie más puede verlos.
- Lo que se publica en internet es únicamente el programa: HTML, CSS, JS, fuentes
  e iconos. Se descarga una vez y luego funciona en modo avión.
- El dinero se guarda **en céntimos, como número entero**, nunca en decimales.
- Los totales no se guardan: se calculan a partir de los movimientos.

## Estructura

```
index.html         Estructura de la pantalla
manifest.json      Datos de instalación (nombre, iconos, colores)
sw.js              Service worker: hace que funcione sin internet
css/estilos.css    Sistema de diseño Miguel Ciudad (marino / azul / dorado)
css/fuentes.css    IBM Plex Sans + Mono servidas localmente
js/datos.js        Categorías por defecto, formato de dinero y fechas
js/db.js           Acceso a la base de datos del navegador
js/app.js          Lógica de pantalla e interacción
fonts/             IBM Plex (woff2)
iconos/            Icono de la app: monograma MC
```

## Al cambiar algo del código

Subir el número de `VERSION` en `sw.js`. Si no, el móvil seguirá enseñando la
versión guardada anteriormente.

## Desarrollo local

```
python -m http.server 8080 --directory .
```

Y abrir <http://localhost:8080>. Hace falta un servidor: los módulos de JavaScript
no funcionan abriendo el `index.html` como archivo suelto.
