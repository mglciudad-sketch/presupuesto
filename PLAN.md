# Plan del proyecto

Estado y hoja de ruta de la app. **Este archivo es la fuente de la verdad**: si
retomas el proyecto tras un parón (o en otro ordenador, o con otra herramienta),
empieza leyendo esto.

- **App publicada:** https://mglciudad-sketch.github.io/presupuesto/
- **Repositorio:** https://github.com/mglciudad-sketch/presupuesto
- **Carpeta local:** `C:\Users\mglci\Proyectos\presupuesto` (desde el 29/11/2026; antes `Escritorio/prueba/presupuesto/`)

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
| 3 | **Recurrentes**: nómina, alquiler, suscripciones que se recuerdan solas | ✅ Hecha |
| 4 | Ver en qué se va el dinero: gráfico por categoría, evolución mensual | ⬜ Siguiente |
| 5 | Visión anual: 12 meses de un vistazo, ahorro acumulado, proyección | ⬜ |
| 6 | Pulido: exportar/importar backup, buscador, edición de movimientos | 🟨 Exportar copia publicado (v6-v7); falta importar |

### Qué hay publicado

| `VERSION` | Qué entró |
|---|---|
| `presupuesto-v1` | Fases 1 y 2: núcleo e instalable |
| `presupuesto-v2` | Fase 2b: rejilla de meses, confirmar borrado, contraste en oscuro |
| `presupuesto-v3` | *(no llegó a publicarse: se quedó corta durante la fase 3)* |
| `presupuesto-v4` | Fase 3 completa: gastos fijos, y sin service worker en local |
| `presupuesto-v5` | La app se recarga sola al entrar una versión nueva |
| `presupuesto-v6` | Ajustes → «Exportar copia»: guarda movimientos, categorías y fijos en un `.json` (publicada el 29/11/2026) |
| `presupuesto-v7` | Compartir envía solo el archivo: con `title`, iOS guardaba además un archivo «texto» |

`VERSION_DB` va por **2** (v1 → v2 añadió el almacén `recurrentes`).

**Fase 3 validada en el iPhone el 15/08/2026.** A partir de aquí la app tiene
datos reales: cualquier cambio en `js/db.js` debe conservarlos.

> **Las PWA se actualizan a la segunda.** Al abrir, el navegador sirve su copia
> guardada y descarga la nueva en paralelo, así que el primer arranque tras
> publicar enseña todavía lo anterior. Parece que la publicación ha fallado, y no
> ha fallado. Desde la v5 la app escucha `controllerchange` y se recarga sola,
> pero si algún día ese código se toca, este es el síntoma que hay que reconocer.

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

### Cómo quedó la fase 3

El `≡` abre un **menú** con «Gastos fijos» y «Categorías». Dentro de Gastos fijos
se definen (nombre, importe, si el importe varía, cada cuánto, día y desde qué
mes) y arriba se ve el **gasto fijo mensual**, con lo trimestral y lo anual ya
repartido a mes para poder compararlo.

Cuando un fijo cae, en la pantalla principal sale un aviso — *«3 apuntes fijos
pendientes»* — que abre la lista para **apuntar** (con el importe editable) o
**saltar** cada uno. Borrar un fijo no toca los movimientos que ya generó.

**El campo se llama «Apuntarlo desde», no «Desde».** No es lo mismo *cuándo
empezó este gasto en tu vida* que *desde qué mes quieres que la app te lo
recuerde*, y la etiqueta corta invitaba a lo primero: poner el año real del
alquiler soltaba ochenta pendientes de golpe. Debajo del campo hay un texto que
se recalcula al vuelo — *«Te preguntará por 80 apuntes atrasados, de enero 2020
a agosto 2026»* — y que se resalta en dorado a partir de siete. Se prefirió esto
a poner un tope de meses: un límite invisible haría que la app ignorase en
silencio la fecha que acabas de escribir.

**Ese campo NO usa `<input type="month">`.** Se probó y falló en pruebas con el
usuario: en el calendario nativo del navegador el año es una cabecera gris que
no parece pulsable, y no se encuentra. Abre la **misma rejilla de meses de la
cabecera**, donde el año va con flechas `‹ 2026 ›`. Una sola forma de elegir un
mes en toda la app, y ya aprendida.

> La rejilla admite `abrirMeses({mesResaltado, alElegir, porEncimaDeTodo})`. Sin
> argumentos navega por la pantalla principal; con `alElegir` avisa a quien la
> abrió. `porEncimaDeTodo` la sube al tercer piso de z-index (70/80), porque el
> alta de fijos ya ocupa el segundo. Ojo al conectarla a un botón: hay que
> llamarla como `() => abrirMeses()`, o el evento del clic entra como opciones.

### Fase 3 — Recurrentes (referencia)

Definir una vez los movimientos que se repiten (nómina, alquiler, seguros,
suscripciones) y que se apunten solos cada mes. Sin esto hay que teclear la
nómina y el alquiler a mano todos los meses, y eso se acaba abandonando.

Requiere un almacén nuevo `recurrentes` en IndexedDB, o sea **subir `VERSION_DB`
a 2 en `js/db.js`** y añadir su creación dentro de `onupgradeneeded`. Es la
primera migración del proyecto: el código existente no se toca, solo se añade.

Pantalla objetivo: *"Gasto fijo mensual: X €"* — el dato que más sorprende.

#### Decisiones de la fase 3 (tomadas el 15/08/2026)

- **Se revisa, no se apunta solo.** Los fijos que tocan no entran directamente:
  aparece un aviso («4 apuntes fijos pendientes») y se confirman uno a uno. Si
  se apuntaran solos, una suscripción dada de baja seguiría sumando meses y el
  presupuesto mentiría sin que se note. Se puede *saltar* una ocurrencia.
- **Tres periodicidades:** mensual, trimestral y anual. La trimestral y la anual
  se cuentan desde el `mesInicio` del fijo, que hace de ancla.
- **El importe puede ser fijo o variable.** El alquiler son 800 € siempre; la luz
  ronda los 60 € pero se teclea cada vez. El fijo variable lleva su importe como
  estimación y lo pide al confirmar.
- **El ≡ pasa a ser un menú** («Categorías» y «Gastos fijos»). Motivo medido: con
  «septiembre 2026» en la cabecera quedan 9 px libres y un botón necesita 38, así
  que un cuarto icono no cabe. El menú además deja sitio para las fases 5 y 6.

#### Cómo se sabe qué está pendiente

Cada fijo guarda **`mesesResueltos`**, la lista de meses suyos ya decididos. Los
pendientes son las ocurrencias que le tocan desde su `mesInicio` hasta el mes
actual y no están en esa lista. Al apuntar *o* al saltar se añade ese mes, así
que nada se pregunta dos veces — y si borras a mano un movimiento generado, no
vuelve a aparecer.

> Se probó primero con un único campo `ultimoMesRevisado` (un "hasta aquí"), y
> **se descartó**: con tres meses atrasados, resolver el último daba por
> resueltos los dos anteriores y desaparecían sin preguntar. La lista hace que
> el orden en que los resuelves dé igual.

---

## Lo siguiente: Fase 4 — Ver en qué se va el dinero

Ahora mismo la app te dice *cuánto* gastas, pero no *en qué*. Los datos ya están
todos guardados; falta enseñarlos.

Dos vistas, y merece la pena hacerlas en este orden:

1. **Reparto del mes por categoría.** En qué se fue el dinero de agosto,
   ordenado de mayor a menor, con su porcentaje. Es la que más se mira.
2. **Evolución mes a mes.** Si gastas más o menos que antes, y en qué.

**Sin librerías de gráficos.** El proyecto no tiene compilación ni dependencias y
no vamos a empezar ahora por un gráfico: unas barras se dibujan con CSS, y si
hace falta algo redondo, con un `<svg>` a mano. Una librería de gráficos pesa más
que toda la app junta y habría que servirla desde el propio proyecto para que
siga funcionando sin cobertura.

Decisiones abiertas para cuando se empiece: dónde vive la pantalla (¿otra entrada
en el menú ≡?), si el reparto va en barras o en anillo, y cuántos meses enseña la
evolución. Los colores de categoría **ya están guardados** en cada categoría
(campo `color`), puestos desde la fase 1 pensando en esto.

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

## ⚠️ Ya hay datos reales

Desde el 15/08/2026 Miguel usa la app en su iPhone con sus movimientos de verdad.
Viven **solo ahí**, en el IndexedDB del móvil: no hay servidor, ni copia, ni
manera de recuperarlos si se pierden. Consecuencias:

- **Ninguna migración puede borrar ni recrear un almacén.** El patrón bueno ya
  está en `abrirDB()`: `if (!db.objectStoreNames.contains(...))` y solo añadir.
  Al subir `VERSION_DB`, probar antes la migración partiendo de una base de la
  versión anterior **con datos dentro**, y comprobar que siguen ahí.
- Los datos de `localhost` son de pruebas y no tienen nada que ver con los del
  móvil: son orígenes distintos y cada uno tiene su almacén. Borrar los de local
  no toca los suyos.
- **La fase 6 incluye exportar/importar copia de seguridad.** Cuanto antes se
  haga, menos expuesto está todo esto. Si en algún momento hay que elegir qué
  adelantar, ese es el candidato.
- **Exportar ya está hecho (v6, publicada el 29/11/2026; v7 quita el archivo «texto» extra).** Ajustes →
  «Exportar copia» lee los tres almacenes en una sola transacción de lectura y
  genera `presupuesto-copia-AAAA-MM-DD.json` (`app`, `formatoCopia: 1`,
  `versionDB`, `exportado`, `movimientos`, `categorias`, `recurrentes`). No
  escribe nada en la base de datos. En el iPhone abre el menú de Compartir
  (Guardar en Archivos → OneDrive). La copia se prepara al abrir el menú porque
  Safari solo deja compartir en el mismo instante del toque. Falta **importar**:
  restaurar desde ese archivo sin pisar datos sin preguntar.

---

## Al retomar el proyecto

1. Abre la terminal en **`C:\Users\mglci\Proyectos\presupuesto`**. El
   `CLAUDE.md` del proyecto está aquí, excluido de git.
2. Arranca el servidor local:
   `python -m http.server 8080`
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

### En local el service worker no se registra

`js/app.js` **no registra el service worker en `localhost`**, y desmonta el que
hubiera quedado de antes junto con sus cachés. Sin esto, mientras desarrollas el
navegador sigue sirviendo su copia guardada y los cambios "no se ven" por mucho
que recargues, hasta que subes `VERSION`. Pasó de verdad: un campo ya cambiado en
disco seguía saliendo con la versión vieja en pantalla.

Si alguna vez vuelves a ver una pantalla que no se corresponde con el código,
**recarga forzando con `Ctrl + Shift + R`** una sola vez: eso salta el service
worker, carga el código nuevo y el propio código ya lo desmonta para siempre.

El modo offline se prueba en el sitio publicado, que es donde importa.
