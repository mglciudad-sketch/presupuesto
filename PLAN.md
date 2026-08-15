# Plan del proyecto

Estado y hoja de ruta de la app. **Este archivo es la fuente de la verdad**: si
retomas el proyecto tras un parón (o en otro ordenador, o con otra herramienta),
empieza leyendo esto.

- **App publicada:** https://mglciudad-sketch.github.io/presupuesto/
- **Repositorio:** https://github.com/mglciudad-sketch/presupuesto
- **Carpeta local:** `Escritorio/prueba/presupuesto/`

---

## Qué es esto

App de presupuesto mensual y anual para iPhone. Es una **PWA** (web instalable),
no una app nativa: Miguel trabaja en Windows y una app nativa de iOS exige un Mac
con Xcode. Se instala desde Safari con *Compartir → Añadir a pantalla de inicio*.

JavaScript puro, sin framework y sin proceso de compilación. Los datos viven en
IndexedDB, **solo en el dispositivo**: no hay servidor, ni cuenta, ni nube.

---

## Estado

| Fase | Qué incluye | Estado |
|---|---|---|
| 1 | Núcleo: alta de movimientos, resumen del mes, lista por días, categorías | ✅ Hecha |
| 2 | Instalable: manifest, service worker, iconos, publicación en GitHub Pages | ✅ Hecha |
| 2b | Repaso: rejilla de meses, confirmación al borrar, contraste en modo oscuro | ✅ Hecha |
| 3 | **Recurrentes**: nómina, alquiler, suscripciones autogeneradas cada mes | ⬜ Siguiente |
| 4 | Ver en qué se va el dinero: gráfico por categoría, evolución mensual | ⬜ |
| 5 | Visión anual: 12 meses de un vistazo, ahorro acumulado, proyección | ⬜ |
| 6 | Pulido: exportar/importar backup, buscador, edición de movimientos | ⬜ |

### Lo que entró en la 2b

- **Rejilla de meses.** El título del mes de la cabecera es un botón (lleva un ▾
  dorado que lo delata). Abre una hoja con el año arriba y los doce meses en
  rejilla, un punto dorado en los que tienen movimientos, y un botón «Hoy».
  Antes, llegar a marzo de 2025 eran diecisiete toques a la flecha ‹.
- **Confirmación al borrar un movimiento.** El ✕ borraba al primer toque y sin
  deshacer. Ahora pregunta diciendo qué se borra: *«¿Borrar el gasto de 42,50 €
  en Supermercado?»*. Un «¿Seguro?» a secas no sirve si has tocado la fila que no era.
- **Contraste del modo oscuro** (fallo que venía de la fase 1): ver abajo.

La edición de movimientos se valoró aquí y **se dejó a propósito para la fase 6**.

### Lo siguiente: Fase 3 — Recurrentes

Definir una vez los movimientos que se repiten (nómina, alquiler, seguros,
suscripciones) y que se apunten solos cada mes. Sin esto hay que teclear la
nómina y el alquiler a mano todos los meses, y eso se acaba abandonando.

Requiere un almacén nuevo `recurrentes` en IndexedDB, o sea **subir `VERSION_DB`
a 2 en `js/db.js`** y añadir su creación dentro de `onupgradeneeded`. Es la
primera migración del proyecto: el código existente no se toca, solo se añade.

Pantalla objetivo: *"Gasto fijo mensual: X €"* — el dato que más sorprende.

---

## Decisiones tomadas (no volver a discutirlas)

- **PWA, no app nativa.** Windows, sin Mac. Cerrado.
- **Entrada manual** de gastos, sin conexión bancaria ni importación de CSV.
- **El dinero se guarda en céntimos, como entero.** Nunca decimales: `0.1 + 0.2`
  no da `0.3` en coma flotante.
- **Los totales no se guardan, se calculan** a partir de los movimientos. Guardar
  un total permite que se desincronice de la realidad.
- **Las fechas son texto `"2026-08-15"`**, no objetos `Date`: se ordenan solas y
  los 7 primeros caracteres ya son el mes, que es como se indexa.
- **Estilo visual:** sistema de diseño Miguel Ciudad (marino `#0F1F3D`, azul medio
  `#2E4A7D`, dorado `#D4AF37`, IBM Plex Sans + Mono). Dos excepciones aprobadas:
  se usan **emoji** como iconos de categoría, y **todo número negativo va en rojo**.
- **El azul medio `#2E4A7D` no vale como color de texto en modo oscuro.** Nació
  para bordes sobre fondo claro; sobre el marino da 1,86:1 de contraste y no se
  lee (el mínimo legible es 4,5:1). Para texto secundario existe el token
  **`--color-texto-suave`**, que es el mismo azul en claro y uno aclarado
  (`#8FA6CE`) en oscuro. Al añadir texto secundario, usar ese, nunca
  `--color-primary-medium`, que se queda solo para bordes y fondos.
- **No se puede borrar una categoría en uso**: dejaría movimientos huérfanos.
- **Las fuentes se sirven desde el proyecto**, no desde Google: la app tiene que
  funcionar sin cobertura.

---

## Al retomar el proyecto

1. Abre la terminal en **`Escritorio\prueba`** (la carpeta de arriba, no
   `presupuesto`) — ahí es donde Claude Code guarda la memoria del proyecto.
2. Arranca el servidor local:
   `python -m http.server 8080 --directory presupuesto`
3. Abre <http://localhost:8080>.

### Publicar los cambios

```
git add -A
git commit -m "Descripción de lo que cambia"
git push
```

GitHub Pages se actualiza solo en 1-3 minutos.

> ⚠️ **Antes de publicar cualquier cambio en el código, sube el número de
> `VERSION` en `sw.js`.** Si no, los móviles que ya tengan la app instalada
> seguirán sirviendo la copia guardada y parecerá que el cambio no funciona.
> Es el error más común con las PWA.
