// db.js — La base de datos. Todo lo que toca IndexedDB vive aquí y solo aquí.
//
// IndexedDB es la base de datos que Safari/Chrome llevan dentro. Guarda los datos
// en tu propio móvil, no en internet. Su API es antigua y usa "eventos" en vez de
// promesas, así que la envolvemos una vez aquí y el resto de la app la usa cómoda.

import { CATEGORIAS_POR_DEFECTO, mesDeFecha } from './datos.js';

const NOMBRE_DB = 'presupuesto';
const VERSION_DB = 1;

// Los "almacenes" son como tablas.
const MOVIMIENTOS = 'movimientos';
const CATEGORIAS = 'categorias';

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
