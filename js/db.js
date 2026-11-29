// db.js — La base de datos. Todo lo que toca IndexedDB vive aquí y solo aquí.
//
// IndexedDB es la base de datos que Safari/Chrome llevan dentro. Guarda los datos
// en tu propio móvil, no en internet. Su API es antigua y usa "eventos" en vez de
// promesas, así que la envolvemos una vez aquí y el resto de la app la usa cómoda.

import { CATEGORIAS_POR_DEFECTO, mesDeFecha } from './datos.js';

const NOMBRE_DB = 'presupuesto';
// v1 → v2 (fase 3): se añade el almacén `recurrentes`. Los almacenes que ya
// existían no se tocan, así que los datos de quien venga de la v1 se conservan.
const VERSION_DB = 2;

// Los "almacenes" son como tablas.
const MOVIMIENTOS = 'movimientos';
const CATEGORIAS = 'categorias';
const RECURRENTES = 'recurrentes';

let dbPromesa = null;

/** Convierte una petición de IndexedDB (con eventos) en una promesa normal. */
function promesa(peticion) {
  return new Promise((resolver, rechazar) => {
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });
}

/** Abre la base de datos (y la crea la primera vez). */
export function abrirDB() {
  if (dbPromesa) return dbPromesa;

  dbPromesa = new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(NOMBRE_DB, VERSION_DB);

    // Esto solo se ejecuta la primera vez, o cuando subimos VERSION_DB.
    // Es el único sitio donde se puede cambiar la estructura de la base de datos.
    peticion.onupgradeneeded = (evento) => {
      const db = evento.target.result;

      if (!db.objectStoreNames.contains(MOVIMIENTOS)) {
        const almacen = db.createObjectStore(MOVIMIENTOS, {
          keyPath: 'id',
          autoIncrement: true,
        });
        // Un índice es un atajo de búsqueda. Sin él, pedir "los movimientos de
        // agosto" obligaría a recorrer TODOS los movimientos de tu vida.
        almacen.createIndex('porMes', 'mes');
        almacen.createIndex('porFecha', 'fecha');
      }

      if (!db.objectStoreNames.contains(CATEGORIAS)) {
        db.createObjectStore(CATEGORIAS, { keyPath: 'id' });
      }

      // Añadido en la v2. Cada `if` comprueba antes si el almacén ya existe, así
      // que este bloque se ejecuta tanto si vienes de la v1 como si instalas de
      // cero, y en ningún caso destruye lo que ya había.
      if (!db.objectStoreNames.contains(RECURRENTES)) {
        db.createObjectStore(RECURRENTES, { keyPath: 'id', autoIncrement: true });
      }
    };

    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });

  return dbPromesa;
}

/** Ejecuta una operación sobre un almacén. `modo` es 'readonly' o 'readwrite'. */
async function conAlmacen(nombre, modo, operacion) {
  const db = await abrirDB();
  const transaccion = db.transaction(nombre, modo);
  const resultado = await operacion(transaccion.objectStore(nombre));
  // Esperamos a que la transacción se confirme de verdad antes de seguir.
  await new Promise((resolver, rechazar) => {
    transaccion.oncomplete = resolver;
    transaccion.onerror = () => rechazar(transaccion.error);
    transaccion.onabort = () => rechazar(transaccion.error);
  });
  return resultado;
}

// --- Categorías ---

export async function obtenerCategorias() {
  return conAlmacen(CATEGORIAS, 'readonly', (almacen) => promesa(almacen.getAll()));
}

/** La primera vez que se abre la app, sembramos las categorías por defecto. */
export async function sembrarCategoriasSiHaceFalta() {
  const existentes = await obtenerCategorias();
  if (existentes.length > 0) return existentes;

  await conAlmacen(CATEGORIAS, 'readwrite', (almacen) => {
    for (const categoria of CATEGORIAS_POR_DEFECTO) almacen.put(categoria);
  });
  return obtenerCategorias();
}

/** Crea o actualiza una categoría. Si el id ya existe, la sobrescribe. */
export async function guardarCategoria(categoria) {
  return conAlmacen(CATEGORIAS, 'readwrite', (almacen) => promesa(almacen.put(categoria)));
}

export async function borrarCategoria(id) {
  return conAlmacen(CATEGORIAS, 'readwrite', (almacen) => promesa(almacen.delete(id)));
}

/**
 * ¿Cuántos movimientos usan esta categoría?
 * Recorremos todos los movimientos en vez de usar un índice: para un uso personal
 * son unos pocos miles de registros y tarda milisegundos. Si algún día se notara
 * lento, se añadiría un índice por categoría subiendo VERSION_DB.
 */
export async function contarUsosDeCategoria(id) {
  const movimientos = await todosLosMovimientos();
  return movimientos.filter((m) => m.categoriaId === id).length;
}

// --- Movimientos ---

/**
 * Guarda un movimiento nuevo.
 * @param {{fecha: string, importe: number, tipo: 'gasto'|'ingreso',
 *          categoriaId: string, nota?: string}} movimiento
 *        `importe` va en céntimos y SIEMPRE positivo; el signo lo marca `tipo`.
 */
export async function guardarMovimiento(movimiento) {
  const registro = {
    ...movimiento,
    nota: movimiento.nota ?? '',
    mes: mesDeFecha(movimiento.fecha), // se calcula aquí para poder indexarlo
    creado: Date.now(),
  };
  return conAlmacen(MOVIMIENTOS, 'readwrite', (almacen) => promesa(almacen.add(registro)));
}

export async function borrarMovimiento(id) {
  return conAlmacen(MOVIMIENTOS, 'readwrite', (almacen) => promesa(almacen.delete(id)));
}

/** Todos los movimientos de un mes ("2026-08"), del más reciente al más antiguo. */
export async function movimientosDelMes(mes) {
  const lista = await conAlmacen(MOVIMIENTOS, 'readonly', (almacen) =>
    promesa(almacen.index('porMes').getAll(IDBKeyRange.only(mes)))
  );
  // Ordenamos por fecha descendente; y dentro del mismo día, lo último apuntado arriba.
  return lista.sort((a, b) =>
    a.fecha === b.fecha ? b.creado - a.creado : b.fecha.localeCompare(a.fecha)
  );
}

/**
 * Los meses que tienen algo apuntado, como conjunto: {"2026-07", "2026-08"}.
 * Sirve para marcar con un punto los meses con datos en la rejilla de meses.
 * Igual que en contarUsosDeCategoria, recorremos todo: con unos miles de
 * movimientos son milisegundos, y la rejilla solo se abre cuando la pides.
 */
export async function mesesConMovimientos() {
  const movimientos = await todosLosMovimientos();
  return new Set(movimientos.map((m) => m.mes));
}

/** Todos los movimientos, sin filtrar. Lo usaremos para la vista anual y el backup. */
export async function todosLosMovimientos() {
  return conAlmacen(MOVIMIENTOS, 'readonly', (almacen) => promesa(almacen.getAll()));
}

// --- Copia de seguridad ---

/**
 * Lee TODO lo guardado para hacer una copia: movimientos, categorías y fijos.
 * Solo lee: no escribe ni cambia nada de la base de datos.
 * Usa una única transacción para los tres almacenes, así la copia es una foto
 * coherente de un mismo instante (no puede colarse un apunte entre una lectura
 * y la siguiente).
 */
export async function exportarTodo() {
  const db = await abrirDB();
  const transaccion = db.transaction([MOVIMIENTOS, CATEGORIAS, RECURRENTES], 'readonly');
  const [movimientos, categorias, recurrentes] = await Promise.all([
    promesa(transaccion.objectStore(MOVIMIENTOS).getAll()),
    promesa(transaccion.objectStore(CATEGORIAS).getAll()),
    promesa(transaccion.objectStore(RECURRENTES).getAll()),
  ]);
  return {
    app: 'presupuesto',
    formatoCopia: 1,
    versionDB: VERSION_DB,
    exportado: new Date().toISOString(),
    movimientos,
    categorias,
    recurrentes,
  };
}

// --- Recurrentes (gastos e ingresos fijos) ---
//
// Un recurrente NO es un movimiento: es la *plantilla* de un movimiento que se
// repite. Los movimientos de verdad se crean al confirmarlo desde la pantalla
// de pendientes. Forma de un recurrente:
//
//   { id, nombre, tipo, categoriaId, importe, importeVariable, dia,
//     periodicidad: 'mensual'|'trimestral'|'anual',
//     mesInicio: '2026-08',            // ancla: desde aquí se cuentan las repeticiones
//     mesesResueltos: ['2026-08', …]   // los que ya se apuntaron o se saltaron
//   }

export async function obtenerRecurrentes() {
  return conAlmacen(RECURRENTES, 'readonly', (almacen) => promesa(almacen.getAll()));
}

/** Crea o actualiza un fijo. Sin `id`, IndexedDB le asigna uno nuevo. */
export async function guardarRecurrente(recurrente) {
  return conAlmacen(RECURRENTES, 'readwrite', (almacen) => promesa(almacen.put(recurrente)));
}

export async function borrarRecurrente(id) {
  return conAlmacen(RECURRENTES, 'readwrite', (almacen) => promesa(almacen.delete(id)));
}

/**
 * Da por resuelta UNA ocurrencia (un fijo en un mes concreto).
 * Se llama tanto al apuntarla como al saltarla: en los dos casos ya está
 * decidida y no debe volver a aparecer. Se guarda mes a mes, y no como un
 * "hasta aquí", para que resolverlos en cualquier orden no se lleve por delante
 * los meses anteriores que siguen pendientes.
 */
export async function marcarOcurrenciaResuelta(id, mes) {
  return conAlmacen(RECURRENTES, 'readwrite', async (almacen) => {
    const recurrente = await promesa(almacen.get(id));
    if (!recurrente) return;                       // lo han borrado mientras tanto
    recurrente.mesesResueltos = recurrente.mesesResueltos ?? [];
    if (!recurrente.mesesResueltos.includes(mes)) recurrente.mesesResueltos.push(mes);
    return promesa(almacen.put(recurrente));
  });
}
