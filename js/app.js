// app.js — El cerebro de la app: qué se enseña en pantalla y qué pasa al tocar.
//
// Idea de fondo: hay un "estado" (qué mes miro, qué estoy tecleando) y una función
// que pinta la pantalla a partir de ese estado. Cuando algo cambia, cambiamos el
// estado y volvemos a pintar. Nunca tocamos la pantalla a mano por otro lado.

import {
  sembrarCategoriasSiHaceFalta, obtenerCategorias, guardarCategoria, borrarCategoria,
  contarUsosDeCategoria, guardarMovimiento, borrarMovimiento, movimientosDelMes,
  mesesConMovimientos,
} from './db.js';
import {
  formatearEuros, formatearNumero, hoy, mesDeFecha, nombreMes, desplazarMes, etiquetaDia,
  MESES,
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
// Para ir a un mes lejano sin dar veinte toques a la flecha. Se abre tocando el
// título del mes en la cabecera.

async function abrirMeses() {
  estado.anioRejilla = Number(estado.mes.slice(0, 4));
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
    boton.classList.toggle('actual', mes === estado.mes);
    boton.classList.toggle('con-datos', conDatos.has(mes));
    boton.textContent = MESES[i];

    boton.addEventListener('click', () => irAlMes(mes));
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
  elementos.tituloMes.addEventListener('click', abrirMeses);
  $('cerrar-meses').addEventListener('click', cerrarMeses);
  elementos.fondoMeses.addEventListener('click', cerrarMeses);
  $('anio-anterior').addEventListener('click', () => desplazarAnio(-1));
  $('anio-siguiente').addEventListener('click', () => desplazarAnio(1));
  $('ir-a-hoy').addEventListener('click', () => irAlMes(mesDeFecha(hoy())));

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

  // --- Pantalla de categorías ---
  $('abrir-categorias').addEventListener('click', () => abrirCategorias('gasto'));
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

    // La rejilla de meses se abre sola, nunca a la vez que el alta.
    if (!elementos.hojaMeses.hidden) {
      if (evento.key === 'Escape')     cerrarMeses();
      if (evento.key === 'ArrowLeft')  desplazarAnio(-1);
      if (evento.key === 'ArrowRight') desplazarAnio(1);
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
}

// Registramos el service worker: es lo que permite abrir la app sin cobertura.
// Va fuera de iniciar() a propósito — si algo fallara aquí, la app debe seguir
// funcionando igual, solo que sin modo offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .catch((error) => console.warn('Modo offline no disponible:', error));
  });
}

iniciar().catch((error) => {
  document.body.innerHTML =
    `<p class="vacio"><strong>⚠️</strong>No se pudo abrir la app.<br>${escapar(String(error))}</p>`;
});
