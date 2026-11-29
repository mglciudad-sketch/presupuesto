// app.js — El cerebro de la app: qué se enseña en pantalla y qué pasa al tocar.
//
// Idea de fondo: hay un "estado" (qué mes miro, qué estoy tecleando) y una función
// que pinta la pantalla a partir de ese estado. Cuando algo cambia, cambiamos el
// estado y volvemos a pintar. Nunca tocamos la pantalla a mano por otro lado.

import {
  sembrarCategoriasSiHaceFalta, obtenerCategorias, guardarCategoria, borrarCategoria,
  contarUsosDeCategoria, guardarMovimiento, borrarMovimiento, movimientosDelMes,
  mesesConMovimientos, obtenerRecurrentes, guardarRecurrente, borrarRecurrente,
  marcarOcurrenciaResuelta, exportarTodo,
} from './db.js';
import {
  formatearEuros, formatearNumero, hoy, mesDeFecha, nombreMes, desplazarMes, etiquetaDia,
  MESES, PERIODICIDADES, ocurrenciasPendientes, fechaDelMes, aCentimos,
} from './datos.js';

// --- Estado ---
const estado = {
  mes: mesDeFecha(hoy()),   // el mes que se está viendo
  categorias: [],
  tipo: 'gasto',            // qué se está dando de alta
  centimos: 0,              // el importe que se está tecleando
  categoriaId: null,        // la categoría elegida (null = todavía ninguna)
  fecha: hoy(),             // la fecha del movimiento nuevo
  tipoCategorias: 'gasto',  // qué pestaña se ve en la pantalla de categorías
  anioRejilla: null,        // el año que se ve en la rejilla de meses
  mesResaltado: null,       // qué mes sale marcado en la rejilla
  mesInicioFijo: null,      // el mes elegido para el fijo que se está creando
  recurrentes: [],          // los gastos e ingresos fijos definidos
  pendientes: [],           // [{recurrente, mes}] que tocan y aún no se han resuelto
  tipoFijo: 'gasto',        // qué se está dando de alta en el formulario de fijos
  categoriaIdFijo: null,    // la categoría elegida para el fijo nuevo
};

// --- Atajos para no repetir document.getElementById cien veces ---
const $ = (id) => document.getElementById(id);
const elementos = {
  tituloMes: $('titulo-mes'),
  ingresos: $('total-ingresos'),
  gastos: $('total-gastos'),
  saldo: $('total-saldo'),
  lista: $('lista'),
  hoja: $('hoja-alta'),
  fondoOscuro: $('fondo-oscuro'),
  importe: $('importe'),
  nota: $('nota'),
  categorias: $('categorias'),
  guardar: $('guardar'),
  cambiarFecha: $('cambiar-fecha'),
  selectorFecha: $('selector-fecha'),
  hojaMeses: $('hoja-meses'),
  fondoMeses: $('fondo-meses'),
  rejillaMeses: $('rejilla-meses'),
  anioActual: $('anio-actual'),
  // Menú
  hojaMenu: $('hoja-menu'),
  fondoMenu: $('fondo-menu'),
  // Gastos fijos
  hojaFijos: $('hoja-fijos'),
  fondoFijos: $('fondo-fijos'),
  listaFijos: $('lista-fijos'),
  gastoFijoMensual: $('gasto-fijo-mensual'),
  gastoFijoNota: $('gasto-fijo-nota'),
  // Alta de gasto fijo
  hojaNuevoFijo: $('hoja-nuevo-fijo'),
  fondoNuevoFijo: $('fondo-nuevo-fijo'),
  formularioFijo: $('formulario-fijo'),
  fijoNombre: $('fijo-nombre'),
  fijoImporte: $('fijo-importe'),
  fijoVariable: $('fijo-variable'),
  fijoPeriodicidad: $('fijo-periodicidad'),
  fijoDia: $('fijo-dia'),
  fijoDesde: $('fijo-desde'),
  categoriasFijo: $('categorias-fijo'),
  avisoAtraso: $('aviso-atraso'),
  crearFijo: $('crear-fijo'),
  // Pendientes
  avisoPendientes: $('aviso-pendientes'),
  avisoTitulo: $('aviso-titulo'),
  avisoDetalle: $('aviso-detalle'),
  hojaPendientes: $('hoja-pendientes'),
  fondoPendientes: $('fondo-pendientes'),
  listaPendientes: $('lista-pendientes'),
  hojaCategorias: $('hoja-categorias'),
  fondoCategorias: $('fondo-categorias'),
  listaCategorias: $('lista-categorias'),
  formularioCategoria: $('formulario-categoria'),
  filaEmojis: $('fila-emojis'),
  nuevoIcono: $('nuevo-icono'),
  nuevoNombre: $('nuevo-nombre'),
  crearCategoria: $('crear-categoria'),
};

// ====== Pintar la pantalla principal ======

async function pintarMes() {
  elementos.tituloMes.textContent = nombreMes(estado.mes);

  const movimientos = await movimientosDelMes(estado.mes);

  // Los totales se CALCULAN a partir de los movimientos, nunca se guardan.
  // Si guardáramos el total, tarde o temprano se desincronizaría de la realidad.
  let ingresos = 0, gastos = 0;
  for (const m of movimientos) {
    if (m.tipo === 'ingreso') ingresos += m.importe;
    else gastos += m.importe;
  }

  elementos.ingresos.textContent = formatearEuros(ingresos);
  elementos.gastos.textContent = formatearEuros(gastos);
  const saldo = ingresos - gastos;
  elementos.saldo.textContent = formatearEuros(saldo);
  elementos.saldo.className = 'resumen-valor' + (saldo < 0 ? ' negativo' : '');

  pintarLista(movimientos);
}

function pintarLista(movimientos) {
  elementos.lista.innerHTML = '';

  if (movimientos.length === 0) {
    elementos.lista.innerHTML = `
      <div class="vacio">
        <strong>Sin movimientos</strong>
        No hay nada apuntado en ${nombreMes(estado.mes)}.
        Pulsa «Nuevo apunte» para empezar.
      </div>`;
    return;
  }

  // Agrupamos por día para que la lista se lea como un diario.
  const porDia = new Map();
  for (const m of movimientos) {
    if (!porDia.has(m.fecha)) porDia.set(m.fecha, []);
    porDia.get(m.fecha).push(m);
  }

  for (const [fecha, delDia] of porDia) {
    const totalDia = delDia.reduce(
      (suma, m) => suma + (m.tipo === 'ingreso' ? m.importe : -m.importe), 0);

    const grupo = document.createElement('section');
    grupo.className = 'grupo-dia';
    grupo.innerHTML = `<div class="cabecera-dia">
        <span>${etiquetaDia(fecha)}</span>
        <span class="${claseSegunSigno(totalDia)}">${formatearEuros(totalDia)}</span>
      </div>`;

    for (const m of delDia) grupo.appendChild(crearFilaMovimiento(m));
    elementos.lista.appendChild(grupo);
  }
}

/** Rojo si es negativo, verde si es positivo, neutro si es cero. */
function claseSegunSigno(cantidad) {
  if (cantidad < 0) return 'negativo';
  if (cantidad > 0) return 'positivo';
  return '';
}

function crearFilaMovimiento(movimiento) {
  const categoria = estado.categorias.find((c) => c.id === movimiento.categoriaId);
  const esIngreso = movimiento.tipo === 'ingreso';
  const signo = esIngreso ? '+' : '−';
  // Un gasto es dinero que sale: aunque el importe se guarde en positivo,
  // en pantalla lleva el signo menos y por tanto va en rojo.
  const clase = esIngreso ? 'positivo' : 'negativo';

  const fila = document.createElement('article');
  fila.className = 'movimiento';
  fila.innerHTML = `
    <div class="movimiento-icono">${categoria?.icono ?? '❓'}</div>
    <div class="movimiento-texto">
      <div class="movimiento-categoria">${categoria?.nombre ?? 'Sin categoría'}</div>
      ${movimiento.nota ? `<div class="movimiento-nota">${escapar(movimiento.nota)}</div>` : ''}
    </div>
    <div class="movimiento-importe ${clase}">${signo}${formatearEuros(movimiento.importe)}</div>
    <button class="movimiento-borrar" aria-label="Borrar">✕</button>`;

  // Borrar no se puede deshacer, así que se pregunta antes, igual que al borrar
  // una categoría. El mensaje dice qué se va a borrar: un «¿Seguro?» a secas no
  // sirve de nada si has tocado la fila que no era.
  fila.querySelector('.movimiento-borrar').addEventListener('click', async () => {
    const nombre = categoria?.nombre ?? 'sin categoría';
    const aviso = `¿Borrar el ${esIngreso ? 'ingreso' : 'gasto'} de ` +
                  `${formatearEuros(movimiento.importe)} en ${nombre}?`;
    if (!confirm(aviso)) return;

    await borrarMovimiento(movimiento.id);
    pintarMes();
  });

  return fila;
}

/** Impide que una nota con "<" rompa el HTML. Costumbre sana desde el día uno. */
function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

// ====== Rejilla de meses ======
// Sirve para dos cosas: saltar de mes en la pantalla principal, y elegir el mes
// de inicio de un gasto fijo. Es la misma rejilla en los dos sitios a propósito
// —una sola forma de elegir un mes en toda la app— y sustituye al calendario
// nativo del navegador, donde el año no se ve que se pueda cambiar.

let alElegirMes = irAlMes;          // a quién avisa la rejilla al tocar un mes

/**
 * @param {{mesResaltado?: string, alElegir?: Function, porEncimaDeTodo?: boolean}} opciones
 *        `porEncimaDeTodo` la sube por encima del alta de fijos, que ya está alta.
 */
async function abrirMeses(opciones = {}) {
  alElegirMes = opciones.alElegir ?? irAlMes;
  estado.mesResaltado = opciones.mesResaltado ?? estado.mes;
  estado.anioRejilla = Number(estado.mesResaltado.slice(0, 4));

  elementos.hojaMeses.classList.toggle('hoja-cima', !!opciones.porEncimaDeTodo);
  elementos.fondoMeses.classList.toggle('fondo-cima', !!opciones.porEncimaDeTodo);

  elementos.hojaMeses.hidden = false;
  elementos.fondoMeses.hidden = false;
  await pintarRejillaMeses();
}

function cerrarMeses() {
  elementos.hojaMeses.hidden = true;
  elementos.fondoMeses.hidden = true;
}

async function pintarRejillaMeses() {
  elementos.anioActual.textContent = estado.anioRejilla;

  // Qué meses tienen algo apuntado, para marcarlos con el punto dorado.
  const conDatos = await mesesConMovimientos();

  elementos.rejillaMeses.innerHTML = '';

  for (let i = 0; i < 12; i++) {
    const mes = `${estado.anioRejilla}-${String(i + 1).padStart(2, '0')}`;

    const boton = document.createElement('button');
    boton.className = 'mes-opcion';
    boton.classList.toggle('actual', mes === estado.mesResaltado);
    boton.classList.toggle('con-datos', conDatos.has(mes));
    boton.textContent = MESES[i];

    boton.addEventListener('click', () => alElegirMes(mes));
    elementos.rejillaMeses.appendChild(boton);
  }
}

function irAlMes(mes) {
  estado.mes = mes;
  cerrarMeses();
  pintarMes();
}

function desplazarAnio(anios) {
  estado.anioRejilla += anios;
  pintarRejillaMeses();
}

// ====== Menú ======

function abrirMenu() {
  elementos.hojaMenu.hidden = false;
  elementos.fondoMenu.hidden = false;
  prepararCopia();
}
function cerrarMenu() { elementos.hojaMenu.hidden = true;  elementos.fondoMenu.hidden = true;  }

// ====== Copia de seguridad ======
//
// Tus datos viven solo en este móvil. «Exportar copia» los guarda en un archivo
// .json que tú pones a salvo (por ejemplo, Guardar en Archivos → OneDrive).
//
// La copia se prepara AL ABRIR el menú, no al tocar el botón. Motivo: Safari solo
// deja abrir el menú de Compartir si se hace en el mismo instante del toque. Si
// antes hubiera que esperar a leer la base de datos, Safari lo bloquearía.

let copiaPreparada = null;   // { archivo, resumen } listo para compartir

async function prepararCopia() {
  copiaPreparada = null;
  const detalle = $('menu-exportar-detalle');
  detalle.textContent = 'Preparando…';
  try {
    const copia = await exportarTodo();
    const texto = JSON.stringify(copia, null, 2);
    const nombre = `presupuesto-copia-${hoy()}.json`;
    copiaPreparada = {
      archivo: new File([texto], nombre, { type: 'application/json' }),
      resumen: [contar(copia.movimientos.length, 'apunte', 'apuntes'),
                contar(copia.categorias.length, 'categoría', 'categorías'),
                contar(copia.recurrentes.length, 'fijo', 'fijos')].join(' · '),
    };
    detalle.textContent = copiaPreparada.resumen + textoUltimaCopia();
  } catch (error) {
    detalle.textContent = 'No se ha podido leer los datos';
    console.error(error);
  }
}

const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function textoUltimaCopia() {
  let ultima = null;
  try { ultima = localStorage.getItem('ultimaCopia'); } catch { /* sin almacenamiento */ }
  if (!ultima) return ' · aún no has hecho ninguna';
  const [a, m, d] = ultima.split('-');
  return ` · última: ${d}/${m}/${a}`;
}

function apuntarUltimaCopia() {
  try { localStorage.setItem('ultimaCopia', hoy()); } catch { /* no es grave */ }
}

function exportarCopia() {
  if (!copiaPreparada) {
    alert('La copia aún se está preparando. Espera un segundo y vuelve a tocar.');
    return;
  }
  const { archivo } = copiaPreparada;

  // iPhone: abre el menú de Compartir para elegir dónde guardarla.
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    // Solo el archivo: si se añade `title`, iOS lo guarda como un segundo
    // archivo de texto al lado de la copia (pasó en la v6).
    navigator.share({ files: [archivo] })
      .then(() => { apuntarUltimaCopia(); cerrarMenu(); })
      .catch((error) => {
        if (error.name === 'AbortError') return;          // has cancelado tú
        alert('No se ha podido compartir la copia: ' + error.message);
      });
    return;
  }

  // Ordenador: se descarga como un archivo normal.
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo.name;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  apuntarUltimaCopia();
  cerrarMenu();
}

// ====== Gastos e ingresos fijos ======

async function abrirFijos() {
  cerrarMenu();
  estado.recurrentes = await obtenerRecurrentes();
  pintarFijos();
  elementos.hojaFijos.hidden = false;
  elementos.fondoFijos.hidden = false;
}

function cerrarFijos() {
  elementos.hojaFijos.hidden = true;
  elementos.fondoFijos.hidden = true;
}

/**
 * Lo que se va cada mes pase lo que pase. Un trimestral de 90 € son 30 €/mes y
 * un anual de 600 € son 50 €/mes: para comparar hay que llevarlo todo a la misma
 * unidad. Solo cuenta los gastos; los ingresos fijos se muestran aparte.
 */
function gastoFijoMensual() {
  let centimos = 0;
  for (const r of estado.recurrentes) {
    if (r.tipo !== 'gasto') continue;
    centimos += Math.round(r.importe / PERIODICIDADES[r.periodicidad].meses);
  }
  return centimos;
}

function pintarFijos() {
  elementos.gastoFijoMensual.textContent = formatearEuros(gastoFijoMensual());

  const ingresos = estado.recurrentes.filter((r) => r.tipo === 'ingreso');
  const gastos   = estado.recurrentes.filter((r) => r.tipo === 'gasto');
  elementos.gastoFijoNota.textContent = ingresos.length
    ? `${gastos.length} gasto(s) fijo(s) · ${ingresos.length} ingreso(s) fijo(s)`
    : `${gastos.length} gasto(s) fijo(s)`;

  elementos.listaFijos.innerHTML = '';

  if (estado.recurrentes.length === 0) {
    elementos.listaFijos.innerHTML = `
      <div class="vacio">
        <strong>Sin gastos fijos</strong>
        Define aquí la nómina, el alquiler o las suscripciones y la app te
        recordará apuntarlos cada vez que toquen.
      </div>`;
    return;
  }

  for (const recurrente of estado.recurrentes) {
    elementos.listaFijos.appendChild(crearFilaFijo(recurrente));
  }
}

function crearFilaFijo(recurrente) {
  const categoria = estado.categorias.find((c) => c.id === recurrente.categoriaId);
  const esIngreso = recurrente.tipo === 'ingreso';

  const detalle = [
    PERIODICIDADES[recurrente.periodicidad].nombre,
    `día ${recurrente.dia}`,
    recurrente.importeVariable ? 'importe variable' : null,
  ].filter(Boolean).join(' · ');

  const fila = document.createElement('div');
  fila.className = 'fila-fijo';
  fila.innerHTML = `
    <span class="fila-fijo-icono">${categoria?.icono ?? '🔁'}</span>
    <span class="fila-fijo-texto">
      <span class="fila-fijo-nombre">${escapar(recurrente.nombre)}</span>
      <span class="fila-fijo-detalle">${detalle}</span>
    </span>
    <span class="fila-fijo-importe ${esIngreso ? 'positivo' : 'negativo'}">${
      esIngreso ? '+' : '−'}${formatearEuros(recurrente.importe)}</span>
    <button class="movimiento-borrar" aria-label="Borrar ${escapar(recurrente.nombre)}">✕</button>`;

  fila.querySelector('button').addEventListener('click', async () => {
    if (!confirm(`¿Borrar el fijo "${recurrente.nombre}"?\n\n` +
                 `Los movimientos que ya se apuntaron con él se quedan como están.`)) return;
    await borrarRecurrente(recurrente.id);
    estado.recurrentes = await obtenerRecurrentes();
    pintarFijos();
    await refrescarPendientes();
  });

  return fila;
}

// --- Formulario de alta de un fijo ---

function abrirNuevoFijo() {
  estado.tipoFijo = 'gasto';
  estado.categoriaIdFijo = null;
  elementos.formularioFijo.reset();
  estado.mesInicioFijo = estado.mes;          // por defecto, desde el mes que miras
  elementos.fijoDia.value = 1;
  actualizarTipoFijo();
  actualizarAvisoAtraso();
  elementos.hojaNuevoFijo.hidden = false;
  elementos.fondoNuevoFijo.hidden = false;
}

function cerrarNuevoFijo() {
  elementos.hojaNuevoFijo.hidden = true;
  elementos.fondoNuevoFijo.hidden = true;
}

function actualizarTipoFijo() {
  for (const boton of document.querySelectorAll('#conmutador-fijo .conmutador-opcion')) {
    boton.classList.toggle('activa', boton.dataset.tipo === estado.tipoFijo);
  }
  estado.categoriaIdFijo = null;   // las listas de gasto e ingreso son distintas
  pintarCategoriasFijo();
}

function pintarCategoriasFijo() {
  elementos.categoriasFijo.innerHTML = '';

  for (const categoria of estado.categorias.filter((c) => c.tipo === estado.tipoFijo)) {
    const boton = document.createElement('button');
    boton.type = 'button';                  // si no, envía el formulario al tocarlo
    boton.className = 'categoria';
    boton.classList.toggle('elegida', categoria.id === estado.categoriaIdFijo);
    boton.innerHTML = `<span>${categoria.icono}</span><span>${categoria.nombre}</span>`;
    boton.addEventListener('click', () => {
      estado.categoriaIdFijo = categoria.id;
      pintarCategoriasFijo();
    });
    elementos.categoriasFijo.appendChild(boton);
  }
  actualizarBotonCrearFijo();
}

/**
 * Enseña cuántos meses atrasados va a sacar el fijo que se está creando, ANTES
 * de crearlo. Sin esto, poner "desde enero de 2020" en un alquiler —que es la
 * respuesta sincera a la pregunta— soltaba ochenta pendientes de golpe sin
 * ningún aviso previo.
 */
function actualizarAvisoAtraso() {
  const mesInicio = estado.mesInicioFijo;
  const aviso = elementos.avisoAtraso;

  // El botón enseña el mes elegido; el estado guarda el "2026-08" de verdad.
  elementos.fijoDesde.textContent = mesInicio ? nombreMes(mesInicio) : '—';

  if (!mesInicio) { aviso.textContent = ''; aviso.classList.remove('muchos'); return; }

  // Un recurrente de mentira, solo para contar las ocurrencias que saldrían.
  const cuantos = ocurrenciasPendientes(
    { mesInicio, periodicidad: elementos.fijoPeriodicidad.value, mesesResueltos: [] },
    mesDeFecha(hoy())
  );

  if (cuantos.length === 0) {
    aviso.textContent = 'Empieza más adelante: por ahora no te preguntará nada.';
  } else if (cuantos.length === 1) {
    aviso.textContent = `Te preguntará por 1 apunte: ${nombreMes(cuantos[0])}.`;
  } else {
    aviso.textContent = `Te preguntará por ${cuantos.length} apuntes atrasados, ` +
      `de ${nombreMes(cuantos[0])} a ${nombreMes(cuantos[cuantos.length - 1])}.`;
  }

  // A partir de media docena ya no es un dato, es una advertencia.
  aviso.classList.toggle('muchos', cuantos.length > 6);
}

/** El botón dice en todo momento qué falta, igual que el de guardar un movimiento. */
function actualizarBotonCrearFijo() {
  const nombre = elementos.fijoNombre.value.trim();
  const centimos = aCentimos(elementos.fijoImporte.value);

  const importeVacio = elementos.fijoImporte.value.trim() === '';

  let falta = null;
  if (!nombre)                      falta = 'Escribe el nombre';
  // Vacío y mal escrito son cosas distintas: llamar "no válido" a un campo que
  // ni has tocado parece un error tuyo cuando solo es que falta rellenarlo.
  else if (importeVacio)            falta = 'Escribe el importe';
  else if (centimos === null)       falta = 'El importe no es válido';
  else if (centimos === 0)          falta = 'Escribe el importe';
  else if (!estado.categoriaIdFijo) falta = 'Elige una categoría';

  elementos.crearFijo.disabled = falta !== null;
  elementos.crearFijo.textContent = falta ?? `Crear ${estado.tipoFijo} fijo`;
}

async function crearNuevoFijo(evento) {
  evento.preventDefault();

  const nombre = elementos.fijoNombre.value.trim();
  const importe = aCentimos(elementos.fijoImporte.value);
  if (!nombre || !importe || !estado.categoriaIdFijo) return;

  await guardarRecurrente({
    nombre,
    tipo: estado.tipoFijo,
    categoriaId: estado.categoriaIdFijo,
    importe,
    importeVariable: elementos.fijoVariable.checked,
    periodicidad: elementos.fijoPeriodicidad.value,
    dia: Math.min(31, Math.max(1, Number(elementos.fijoDia.value) || 1)),
    mesInicio: estado.mesInicioFijo || estado.mes,
    mesesResueltos: [],
  });

  estado.recurrentes = await obtenerRecurrentes();
  cerrarNuevoFijo();
  pintarFijos();
  await refrescarPendientes();
}

// ====== Fijos pendientes ======

/** Recalcula qué fijos han caído y siguen sin decidirse, y actualiza el aviso. */
async function refrescarPendientes() {
  estado.recurrentes = await obtenerRecurrentes();
  const mesActual = mesDeFecha(hoy());

  estado.pendientes = [];
  for (const recurrente of estado.recurrentes) {
    for (const mes of ocurrenciasPendientes(recurrente, mesActual)) {
      estado.pendientes.push({ recurrente, mes });
    }
  }
  // Lo más antiguo primero: se revisa en orden cronológico.
  estado.pendientes.sort((a, b) => a.mes.localeCompare(b.mes));

  pintarAvisoPendientes();
}

function pintarAvisoPendientes() {
  const total = estado.pendientes.length;
  elementos.avisoPendientes.hidden = total === 0;
  if (total === 0) return;

  elementos.avisoTitulo.textContent = total === 1
    ? '1 apunte fijo pendiente'
    : `${total} apuntes fijos pendientes`;

  const meses = [...new Set(estado.pendientes.map((p) => p.mes))];
  elementos.avisoDetalle.textContent = meses.length === 1
    ? nombreMes(meses[0])
    : `de ${nombreMes(meses[0])} a ${nombreMes(meses[meses.length - 1])}`;
}

function abrirPendientes() {
  pintarPendientes();
  elementos.hojaPendientes.hidden = false;
  elementos.fondoPendientes.hidden = false;
}

function cerrarPendientes() {
  elementos.hojaPendientes.hidden = true;
  elementos.fondoPendientes.hidden = true;
}

function pintarPendientes() {
  elementos.listaPendientes.innerHTML = '';

  if (estado.pendientes.length === 0) {
    elementos.listaPendientes.innerHTML = `
      <div class="vacio"><strong>Todo al día</strong>No queda ningún fijo por apuntar.</div>`;
    return;
  }

  for (const pendiente of estado.pendientes) {
    elementos.listaPendientes.appendChild(crearFilaPendiente(pendiente));
  }
}

function crearFilaPendiente({ recurrente, mes }) {
  const categoria = estado.categorias.find((c) => c.id === recurrente.categoriaId);

  const fila = document.createElement('div');
  fila.className = 'fila-pendiente';
  fila.innerHTML = `
    <div class="pendiente-cabecera">
      <span class="pendiente-icono">${categoria?.icono ?? '🔁'}</span>
      <span class="pendiente-texto">
        <span class="pendiente-nombre">${escapar(recurrente.nombre)}</span>
        <span class="pendiente-cuando">${nombreMes(mes)}${
          recurrente.importeVariable ? ' · revisa el importe' : ''}</span>
      </span>
    </div>
    <div class="pendiente-acciones">
      <input class="pendiente-importe" type="text" inputmode="decimal"
             value="${formatearNumero(recurrente.importe)}" aria-label="Importe">
      <button type="button" class="boton-saltar">Saltar</button>
      <button type="button" class="boton-apuntar">Apuntar</button>
    </div>`;

  fila.querySelector('.boton-apuntar').addEventListener('click', async () => {
    const centimos = aCentimos(fila.querySelector('.pendiente-importe').value);
    if (centimos === null || centimos === 0) {
      alert('Ese importe no vale. Escribe una cantidad como 42,50.');
      return;
    }
    await guardarMovimiento({
      fecha: fechaDelMes(mes, recurrente.dia),
      importe: centimos,
      tipo: recurrente.tipo,
      categoriaId: recurrente.categoriaId,
      nota: recurrente.nombre,
    });
    await resolverPendiente(recurrente, mes);
  });

  // Saltar también lo da por resuelto: el mes que no pagaste no debe volver a
  // preguntarse cada vez que abres la app.
  fila.querySelector('.boton-saltar').addEventListener('click', async () => {
    await resolverPendiente(recurrente, mes);
  });

  return fila;
}

async function resolverPendiente(recurrente, mes) {
  await marcarOcurrenciaResuelta(recurrente.id, mes);
  await refrescarPendientes();
  pintarPendientes();
  await pintarMes();
  if (estado.pendientes.length === 0) cerrarPendientes();
}

// ====== Hoja de alta ======

function abrirHoja() {
  estado.centimos = 0;
  estado.tipo = 'gasto';
  estado.categoriaId = null;
  estado.fecha = hoy();
  elementos.nota.value = '';
  actualizarImporte();
  actualizarTipo();          // esto ya repinta las categorías del tipo elegido
  actualizarEtiquetaFecha();
  elementos.hoja.hidden = false;
  elementos.fondoOscuro.hidden = false;
}

function cerrarHoja() {
  elementos.hoja.hidden = true;
  elementos.fondoOscuro.hidden = true;
  elementos.nota.blur();
}

function actualizarImporte() {
  elementos.importe.textContent = formatearNumero(estado.centimos) + ' €';
  elementos.importe.classList.toggle('en-cero', estado.centimos === 0);
  actualizarBotonGuardar();
}

function actualizarTipo() {
  // Ojo: hay dos conmutadores Gasto/Ingreso en la app (el del alta y el de
  // categorías). Por eso buscamos solo dentro de #hoja-alta.
  for (const boton of document.querySelectorAll('#hoja-alta .conmutador-opcion')) {
    boton.classList.toggle('activa', boton.dataset.tipo === estado.tipo);
  }
  // Al cambiar de gasto a ingreso, la categoría elegida ya no vale: son listas distintas.
  estado.categoriaId = null;
  pintarCategorias();
}

/** El botón dice en todo momento qué falta para poder guardar. */
function actualizarBotonGuardar() {
  const faltaImporte = estado.centimos === 0;
  const faltaCategoria = !estado.categoriaId;

  elementos.guardar.disabled = faltaImporte || faltaCategoria;

  if (faltaImporte) elementos.guardar.textContent = 'Escribe el importe';
  else if (faltaCategoria) elementos.guardar.textContent = 'Elige una categoría';
  else elementos.guardar.textContent =
    `Guardar ${estado.tipo === 'ingreso' ? 'ingreso' : 'gasto'} de ${formatearNumero(estado.centimos)} €`;
}

function actualizarEtiquetaFecha() {
  elementos.cambiarFecha.textContent = estado.fecha === hoy() ? 'Hoy' : etiquetaDia(estado.fecha);
  elementos.selectorFecha.value = estado.fecha;
}

function pintarCategorias() {
  elementos.categorias.innerHTML = '';
  const visibles = estado.categorias.filter((c) => c.tipo === estado.tipo);

  for (const categoria of visibles) {
    const boton = document.createElement('button');
    boton.className = 'categoria';
    boton.classList.toggle('elegida', categoria.id === estado.categoriaId);
    boton.innerHTML = `<span>${categoria.icono}</span><span>${categoria.nombre}</span>`;
    boton.addEventListener('click', () => {
      estado.categoriaId = categoria.id;
      pintarCategorias();          // repinta para que se vea cuál está marcada
      actualizarBotonGuardar();
    });
    elementos.categorias.appendChild(boton);
  }

  // Casilla final para crear una categoría sin salir del apunte.
  const nueva = document.createElement('button');
  nueva.className = 'categoria categoria-nueva';
  nueva.innerHTML = '<span>＋</span><span>Nueva</span>';
  nueva.addEventListener('click', () => abrirCategorias(estado.tipo));
  elementos.categorias.appendChild(nueva);

  actualizarBotonGuardar();
}

async function guardar() {
  // El botón ya está deshabilitado si falta algo, pero comprobamos igual:
  // aquí también se llega con la tecla Enter.
  if (estado.centimos === 0 || !estado.categoriaId) return;

  await guardarMovimiento({
    fecha: estado.fecha,
    importe: estado.centimos,
    tipo: estado.tipo,
    categoriaId: estado.categoriaId,
    nota: elementos.nota.value.trim(),
  });

  cerrarHoja();
  // Si apuntas algo de otro mes, saltamos a ese mes para que veas que se ha guardado.
  estado.mes = mesDeFecha(estado.fecha);
  pintarMes();
}

/**
 * El teclado va "por céntimos", como los cajeros: cada dígito entra por la derecha.
 * Tecleas 1, 2, 5, 0 y vas viendo 0,01 → 0,12 → 1,25 → 12,50. Sin punto decimal.
 */
function pulsarTecla(tecla) {
  if (tecla === 'C') estado.centimos = 0;
  else if (tecla === 'borrar') estado.centimos = Math.floor(estado.centimos / 10);
  else {
    const nuevo = estado.centimos * 10 + Number(tecla);
    if (nuevo > 99_999_999) return; // tope: 999.999,99 € — evita desbordes absurdos
    estado.centimos = nuevo;
  }
  actualizarImporte();
}

// ====== Modo claro / oscuro ======
// El sistema de diseño manda claro por defecto; el marino "terminal financiero"
// es una variante bajo demanda. La preferencia se recuerda entre sesiones.

function aplicarTema(tema) {
  if (tema === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  localStorage.setItem('tema', tema);
}

function alternarTema() {
  const actual = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  aplicarTema(actual === 'dark' ? 'light' : 'dark');
}

// ====== Pantalla de categorías ======

// Emojis sugeridos para no tener que pelearse con el teclado de emojis del móvil.
const EMOJIS_SUGERIDOS = ['🏷️','🍔','☕','🍺','⛽','🚌','✈️','🏥','🎓','🐶','🎁','👕',
                          '💇','📱','🔧','💡','🎮','📚','💳','🏦','💼','🏋️','🎵','🚿'];

function abrirCategorias(tipo = 'gasto') {
  estado.tipoCategorias = tipo;
  elementos.nuevoNombre.value = '';
  elementos.nuevoIcono.value = '🏷️';
  actualizarBotonCrear();
  pintarPantallaCategorias();
  elementos.hojaCategorias.hidden = false;
  elementos.fondoCategorias.hidden = false;
}

function cerrarCategorias() {
  elementos.hojaCategorias.hidden = true;
  elementos.fondoCategorias.hidden = true;
}

function pintarPantallaCategorias() {
  for (const boton of document.querySelectorAll('#conmutador-categorias .conmutador-opcion')) {
    boton.classList.toggle('activa', boton.dataset.tipo === estado.tipoCategorias);
  }

  elementos.listaCategorias.innerHTML = '';
  const visibles = estado.categorias.filter((c) => c.tipo === estado.tipoCategorias);

  for (const categoria of visibles) {
    const fila = document.createElement('div');
    fila.className = 'fila-categoria';
    fila.innerHTML = `
      <span class="fila-categoria-icono">${categoria.icono}</span>
      <span class="fila-categoria-nombre">${escapar(categoria.nombre)}</span>
      <button class="movimiento-borrar" aria-label="Borrar ${escapar(categoria.nombre)}">✕</button>`;

    fila.querySelector('button').addEventListener('click', () => intentarBorrarCategoria(categoria));
    elementos.listaCategorias.appendChild(fila);
  }
}

/**
 * Borrar una categoría que tiene movimientos dejaría esos movimientos huérfanos:
 * seguirían ahí, pero sin nombre ni icono. Así que primero comprobamos si se usa.
 */
async function intentarBorrarCategoria(categoria) {
  const usos = await contarUsosDeCategoria(categoria.id);

  if (usos > 0) {
    alert(`No se puede borrar "${categoria.nombre}": la usan ${usos} movimiento(s).\n\n` +
          `Cambia primero esos movimientos de categoría, o bórralos.`);
    return;
  }
  if (!confirm(`¿Borrar la categoría "${categoria.nombre}"?`)) return;

  await borrarCategoria(categoria.id);
  estado.categorias = await obtenerCategorias();
  pintarPantallaCategorias();
  pintarCategorias();
}

function actualizarBotonCrear() {
  elementos.crearCategoria.disabled = elementos.nuevoNombre.value.trim().length === 0;
}

async function crearNuevaCategoria(evento) {
  evento.preventDefault();

  const nombre = elementos.nuevoNombre.value.trim();
  const icono = elementos.nuevoIcono.value.trim() || '🏷️';
  if (!nombre) return;

  // El id es interno y no puede repetirse. Lo formamos con el nombre (limpio de
  // acentos y espacios) más la hora exacta, que no se repite nunca.
  const base = nombre.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')  // quita acentos: "Café" → "cafe"
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `${base || 'categoria'}-${Date.now()}`;

  await guardarCategoria({ id, nombre, icono, tipo: estado.tipoCategorias, color: '#94a3b8' });
  estado.categorias = await obtenerCategorias();

  elementos.nuevoNombre.value = '';
  elementos.nuevoIcono.value = '🏷️';
  actualizarBotonCrear();
  pintarPantallaCategorias();

  // Si veníamos de apuntar un movimiento del mismo tipo, la dejamos ya elegida
  // y volvemos: así no pierdes el importe que llevabas tecleado.
  if (!elementos.hoja.hidden && estado.tipoCategorias === estado.tipo) {
    estado.categoriaId = id;
    pintarCategorias();
    cerrarCategorias();
  }
}

// ====== Conexiones (qué hace cada botón) ======

function conectarEventos() {
  $('mes-anterior').addEventListener('click', () => {
    estado.mes = desplazarMes(estado.mes, -1);
    pintarMes();
  });
  $('mes-siguiente').addEventListener('click', () => {
    estado.mes = desplazarMes(estado.mes, 1);
    pintarMes();
  });

  // --- Rejilla de meses ---
  // Sin argumentos: si le pasáramos el evento del clic, iría como «opciones».
  elementos.tituloMes.addEventListener('click', () => abrirMeses());
  $('cerrar-meses').addEventListener('click', cerrarMeses);
  elementos.fondoMeses.addEventListener('click', cerrarMeses);
  $('anio-anterior').addEventListener('click', () => desplazarAnio(-1));
  $('anio-siguiente').addEventListener('click', () => desplazarAnio(1));
  // «Hoy» avisa a quien haya abierto la rejilla, no siempre a la pantalla principal.
  $('ir-a-hoy').addEventListener('click', () => alElegirMes(mesDeFecha(hoy())));

  $('cambiar-tema').addEventListener('click', alternarTema);
  $('abrir-alta').addEventListener('click', abrirHoja);
  $('cancelar-alta').addEventListener('click', cerrarHoja);
  elementos.fondoOscuro.addEventListener('click', cerrarHoja);

  for (const boton of document.querySelectorAll('#hoja-alta .conmutador-opcion')) {
    boton.addEventListener('click', () => {
      estado.tipo = boton.dataset.tipo;
      actualizarTipo();
    });
  }

  // --- Menú (el ≡ ya no abre categorías: abre el menú) ---
  $('abrir-categorias').addEventListener('click', abrirMenu);
  $('cerrar-menu').addEventListener('click', cerrarMenu);
  elementos.fondoMenu.addEventListener('click', cerrarMenu);
  $('menu-categorias').addEventListener('click', () => { cerrarMenu(); abrirCategorias('gasto'); });
  $('menu-fijos').addEventListener('click', abrirFijos);
  $('menu-exportar').addEventListener('click', exportarCopia);

  // --- Gastos fijos ---
  $('cerrar-fijos').addEventListener('click', cerrarFijos);
  elementos.fondoFijos.addEventListener('click', cerrarFijos);
  $('abrir-nuevo-fijo').addEventListener('click', abrirNuevoFijo);
  $('cancelar-fijo').addEventListener('click', cerrarNuevoFijo);
  elementos.fondoNuevoFijo.addEventListener('click', cerrarNuevoFijo);
  elementos.formularioFijo.addEventListener('submit', crearNuevoFijo);
  elementos.fijoNombre.addEventListener('input', actualizarBotonCrearFijo);
  elementos.fijoImporte.addEventListener('input', actualizarBotonCrearFijo);
  // El aviso de meses atrasados depende de estos dos, y solo de estos dos.
  elementos.fijoPeriodicidad.addEventListener('change', actualizarAvisoAtraso);
  elementos.fijoDesde.addEventListener('click', () => abrirMeses({
    mesResaltado: estado.mesInicioFijo,
    porEncimaDeTodo: true,           // el alta de fijos ya está en el segundo piso
    alElegir: (mes) => {
      estado.mesInicioFijo = mes;
      cerrarMeses();
      actualizarAvisoAtraso();
    },
  }));

  for (const boton of document.querySelectorAll('#conmutador-fijo .conmutador-opcion')) {
    boton.addEventListener('click', () => {
      estado.tipoFijo = boton.dataset.tipo;
      actualizarTipoFijo();
    });
  }

  // --- Pendientes ---
  $('abrir-pendientes').addEventListener('click', abrirPendientes);
  $('cerrar-pendientes').addEventListener('click', cerrarPendientes);
  elementos.fondoPendientes.addEventListener('click', cerrarPendientes);

  // --- Pantalla de categorías ---
  $('cerrar-categorias').addEventListener('click', cerrarCategorias);
  elementos.fondoCategorias.addEventListener('click', cerrarCategorias);

  for (const boton of document.querySelectorAll('#conmutador-categorias .conmutador-opcion')) {
    boton.addEventListener('click', () => {
      estado.tipoCategorias = boton.dataset.tipo;
      pintarPantallaCategorias();
    });
  }

  for (const emoji of EMOJIS_SUGERIDOS) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = emoji;
    boton.addEventListener('click', () => { elementos.nuevoIcono.value = emoji; });
    elementos.filaEmojis.appendChild(boton);
  }

  elementos.nuevoNombre.addEventListener('input', actualizarBotonCrear);
  elementos.formularioCategoria.addEventListener('submit', crearNuevaCategoria);

  // Un solo listener para todo el teclado, en vez de doce.
  $('teclado').addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-tecla]');
    if (boton) pulsarTecla(boton.dataset.tecla);
  });

  elementos.guardar.addEventListener('click', guardar);

  // Teclado físico del ordenador. En el iPhone esto no se usa, pero mientras
  // desarrollamos en el PC es mucho más cómodo teclear que ir dando clics.
  document.addEventListener('keydown', (evento) => {
    // La hoja de categorías se abre POR ENCIMA de la de alta. Si está abierta,
    // manda ella: si no, al escribir "Gasolina" el teclado numérico robaría letras.
    if (!elementos.hojaCategorias.hidden) {
      if (evento.key === 'Escape') cerrarCategorias();
      return;
    }

    // La rejilla va antes que el alta de fijos: puede abrirse ENCIMA de ella
    // para elegir el mes de inicio, y entonces manda la de arriba.
    if (!elementos.hojaMeses.hidden) {
      if (evento.key === 'Escape')     cerrarMeses();
      if (evento.key === 'ArrowLeft')  desplazarAnio(-1);
      if (evento.key === 'ArrowRight') desplazarAnio(1);
      return;
    }

    // El alta de un fijo se abre por encima de la lista de fijos, y lleva campos
    // de texto: si no cortamos aquí, el teclado numérico del alta robaría letras.
    if (!elementos.hojaNuevoFijo.hidden) {
      if (evento.key === 'Escape') cerrarNuevoFijo();
      return;
    }

    // Las tres hojas de un solo nivel: se cierran con Escape y nada más.
    if (!elementos.hojaPendientes.hidden) {
      if (evento.key === 'Escape') cerrarPendientes();
      return;
    }
    if (!elementos.hojaFijos.hidden) {
      if (evento.key === 'Escape') cerrarFijos();
      return;
    }
    if (!elementos.hojaMenu.hidden) {
      if (evento.key === 'Escape') cerrarMenu();
      return;
    }

    if (elementos.hoja.hidden) return;              // solo con la hoja abierta
    const escribiendoNota = evento.target === elementos.nota;

    if (evento.key === 'Escape') { cerrarHoja(); return; }
    if (evento.key === 'Enter')  { evento.preventDefault(); guardar(); return; }

    // Si el cursor está en la nota, los números son parte del texto: no los robamos.
    if (escribiendoNota) return;

    if (evento.key >= '0' && evento.key <= '9') { pulsarTecla(evento.key); evento.preventDefault(); }
    else if (evento.key === 'Backspace')        { pulsarTecla('borrar');   evento.preventDefault(); }
    else if (evento.key === 'Delete')           { pulsarTecla('C');        evento.preventDefault(); }
  });

  elementos.cambiarFecha.addEventListener('click', () => {
    // showPicker() abre el calendario nativo; en navegadores viejos no existe
    // y hay que recurrir a un click sobre el campo.
    if (typeof elementos.selectorFecha.showPicker === 'function') {
      elementos.selectorFecha.showPicker();
    } else {
      elementos.selectorFecha.click();
    }
  });
  elementos.selectorFecha.addEventListener('change', () => {
    if (elementos.selectorFecha.value) {
      estado.fecha = elementos.selectorFecha.value;
      actualizarEtiquetaFecha();
    }
  });
}

// ====== Arranque ======

async function iniciar() {
  aplicarTema(localStorage.getItem('tema') || 'light');
  estado.categorias = await sembrarCategoriasSiHaceFalta();
  conectarEventos();
  await pintarMes();
  // Al final del arranque: si hay fijos que han caído, aquí aparece el aviso.
  await refrescarPendientes();
}

// El service worker es lo que permite abrir la app sin cobertura. Va fuera de
// iniciar() a propósito — si algo fallara aquí, la app debe seguir funcionando
// igual, solo que sin modo offline.
//
// EN LOCAL NO SE REGISTRA, y además se desmonta si quedó de antes. Motivo: sirve
// siempre desde su copia guardada, así que mientras desarrollas los cambios "no
// se ven" por más que recargues, hasta subir VERSION en sw.js. Se pierde una
// tarde buscando un fallo que no existe. El modo offline se prueba en el sitio
// publicado, que es donde importa.
const EN_LOCAL = ['localhost', '127.0.0.1', ''].includes(location.hostname);

if (!('serviceWorker' in navigator)) {
  // Nada que hacer: navegador sin soporte.
} else if (EN_LOCAL) {
  navigator.serviceWorker.getRegistrations()
    .then((registros) => Promise.all(registros.map((r) => r.unregister())))
    .then((desmontados) => {
      if (desmontados.length) {
        console.info('Service worker desmontado (estás en local). Recarga una vez más.');
      }
    })
    .catch(() => {});
  // Y le quitamos las copias guardadas, que si no seguiría sirviéndolas.
  if (window.caches) {
    caches.keys().then((nombres) => Promise.all(nombres.map((n) => caches.delete(n)))).catch(() => {});
  }
} else {
  // Si al abrir ya había un service worker mandando, es que la app venía de una
  // copia guardada. Lo apuntamos ANTES de registrar nada.
  const veniaDeCopiaGuardada = !!navigator.serviceWorker.controller;
  let recargando = false;

  /**
   * Cuando una versión nueva toma el mando, recargamos una sola vez.
   *
   * Sin esto, publicar un cambio y abrir la app te seguía enseñando la versión
   * anterior: el service worker nuevo se instala en esa visita, pero la página
   * ya se había cargado de la copia vieja, y había que cerrarla y abrirla otra
   * vez. Parecía que la publicación no había funcionado.
   */
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // La primera instalación de todas también dispara esto, y ahí no hay nada
    // viejo que refrescar: recargar sería un parpadeo gratuito.
    if (!veniaDeCopiaGuardada || recargando) return;
    recargando = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .catch((error) => console.warn('Modo offline no disponible:', error));
  });
}

iniciar().catch((error) => {
  document.body.innerHTML =
    `<p class="vacio"><strong>⚠️</strong>No se pudo abrir la app.<br>${escapar(String(error))}</p>`;
});
