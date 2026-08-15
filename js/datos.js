// datos.js — Categorías por defecto y utilidades de formato.
// Aquí no hay lógica complicada: son los "materiales" que usa el resto de la app.

// Empezamos con pocas categorías a propósito. Las categorías demasiado finas
// se acaban abandonando; ya las partiremos cuando notes que te falta detalle.
export const CATEGORIAS_POR_DEFECTO = [
  // --- Gastos ---
  { id: 'super',        nombre: 'Supermercado',  icono: '🛒', tipo: 'gasto',   color: '#34d399' },
  { id: 'casa',         nombre: 'Casa',          icono: '🏠', tipo: 'gasto',   color: '#60a5fa' },
  { id: 'transporte',   nombre: 'Transporte',    icono: '🚗', tipo: 'gasto',   color: '#f59e0b' },
  { id: 'comida-fuera', nombre: 'Comer fuera',   icono: '🍽️', tipo: 'gasto',   color: '#fb7185' },
  { id: 'ocio',         nombre: 'Ocio',          icono: '🎬', tipo: 'gasto',   color: '#a78bfa' },
  { id: 'salud',        nombre: 'Salud',         icono: '💊', tipo: 'gasto',   color: '#22d3ee' },
  { id: 'compras',      nombre: 'Compras',       icono: '🛍️', tipo: 'gasto',   color: '#f472b6' },
  { id: 'suscripciones',nombre: 'Suscripciones', icono: '📺', tipo: 'gasto',   color: '#818cf8' },
  { id: 'otros-gasto',  nombre: 'Otros',         icono: '📦', tipo: 'gasto',   color: '#94a3b8' },
  // --- Ingresos ---
  { id: 'nomina',       nombre: 'Nómina',        icono: '💰', tipo: 'ingreso', color: '#10b981' },
  { id: 'extra',        nombre: 'Extra',         icono: '✨', tipo: 'ingreso', color: '#84cc16' },
  { id: 'otros-ingreso',nombre: 'Otros',         icono: '📥', tipo: 'ingreso', color: '#94a3b8' },
];

// --- Dinero ---
// REGLA DE ORO: el dinero se guarda SIEMPRE en céntimos, como número entero.
// Nunca en decimales. Los decimales en informática mienten: 0.1 + 0.2 no da 0.3.
// Con enteros, 10 + 20 = 30 céntimos, siempre exacto.

const FORMATO_EUROS = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
});

/** 1250 (céntimos) → "12,50 €" */
export function formatearEuros(centimos) {
  return FORMATO_EUROS.format(centimos / 100);
}

/** 1250 → "12,50" (sin símbolo, para la pantalla de introducir importe) */
export function formatearNumero(centimos) {
  return (centimos / 100).toFixed(2).replace('.', ',');
}

// --- Fechas ---
// Guardamos las fechas como texto "2026-08-15" en vez de como objeto Date.
// Motivo: así se ordenan solas alfabéticamente, no hay líos de zona horaria,
// y "2026-08" (los 7 primeros caracteres) ya es el mes, gratis.

/** Date → "2026-08-15" */
export function aTextoFecha(fecha) {
  const a = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

/** "2026-08-15" → "2026-08" */
export function mesDeFecha(textoFecha) {
  return textoFecha.slice(0, 7);
}

export function hoy() {
  return aTextoFecha(new Date());
}

// Se exporta porque la rejilla de meses necesita los doce nombres sueltos.
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-08" → "agosto 2026" */
export function nombreMes(mes) {
  const [anio, m] = mes.split('-');
  return `${MESES[Number(m) - 1]} ${anio}`;
}

/** "2026-08" + 1 → "2026-09"  |  "2026-08" + (-1) → "2026-07" */
export function desplazarMes(mes, meses) {
  const [anio, m] = mes.split('-').map(Number);
  const total = anio * 12 + (m - 1) + meses;
  const nuevoAnio = Math.floor(total / 12);
  const nuevoMes = (total % 12) + 1;
  return `${nuevoAnio}-${String(nuevoMes).padStart(2, '0')}`;
}

// --- Gastos e ingresos fijos (recurrentes) ---
// Todo lo de aquí abajo son funciones puras: mismos datos de entrada, mismo
// resultado, sin tocar la base ni la pantalla. Así se pueden comprobar sueltas.

export const PERIODICIDADES = {
  mensual:    { nombre: 'Cada mes',     meses: 1  },
  trimestral: { nombre: 'Cada 3 meses', meses: 3  },
  anual:      { nombre: 'Cada año',     meses: 12 },
};

/** Cuántos meses hay de "2026-08" a "2027-02" → 6 */
export function distanciaMeses(desde, hasta) {
  const [a1, m1] = desde.split('-').map(Number);
  const [a2, m2] = hasta.split('-').map(Number);
  return (a2 * 12 + m2) - (a1 * 12 + m1);
}

/**
 * ¿A este fijo le toca caer en este mes?
 * El `mesInicio` hace de ancla: un trimestral que empieza en enero cae en enero,
 * abril, julio y octubre. Nunca antes de su mes de inicio.
 */
export function tocaEnMes(recurrente, mes) {
  if (mes < recurrente.mesInicio) return false;
  const paso = PERIODICIDADES[recurrente.periodicidad].meses;
  return distanciaMeses(recurrente.mesInicio, mes) % paso === 0;
}

/**
 * Los meses en los que este fijo ha caído y todavía no se han resuelto, hasta
 * `hastaMes` incluido. Devuelve [] si está todo al día.
 *
 * Se lleva la cuenta con una LISTA de meses resueltos, no con un "último mes
 * revisado". Con un único mes tope, resolver marzo teniendo enero y febrero
 * atrasados los daría por resueltos también, y desaparecerían sin preguntar.
 * Con la lista, cada mes se resuelve por su cuenta y el orden da igual.
 *
 * Empieza en el mes de inicio, así que dar de alta un fijo con fecha antigua
 * saca de golpe todos sus meses atrasados: es justo lo que se quiere para poder
 * rellenar el histórico.
 */
export function ocurrenciasPendientes(recurrente, hastaMes) {
  const resueltos = recurrente.mesesResueltos ?? [];
  const pendientes = [];
  let mes = recurrente.mesInicio;

  while (mes <= hastaMes) {
    if (tocaEnMes(recurrente, mes) && !resueltos.includes(mes)) pendientes.push(mes);
    mes = desplazarMes(mes, 1);
  }
  return pendientes;
}

/** "800,50" o "800.5" → 80050 céntimos. `null` si no es un importe válido. */
export function aCentimos(texto) {
  const limpio = String(texto).trim().replace(/\s/g, '').replace(',', '.');
  if (limpio === '' || !/^\d*\.?\d*$/.test(limpio)) return null;
  const numero = Number(limpio);
  if (!Number.isFinite(numero) || numero < 0) return null;
  return Math.round(numero * 100);
}

/** "2026-08" + día 5 → "2026-08-05". Si el día no existe (31 en febrero), cae en el último del mes. */
export function fechaDelMes(mes, dia) {
  const [anio, m] = mes.split('-').map(Number);
  const ultimoDia = new Date(anio, m, 0).getDate();   // día 0 del mes siguiente = último de este
  const diaReal = Math.min(dia, ultimoDia);
  return `${mes}-${String(diaReal).padStart(2, '0')}`;
}

/** "2026-08-15" → "sábado, 15" (para las cabeceras de día de la lista) */
export function etiquetaDia(textoFecha) {
  const [a, m, d] = textoFecha.split('-').map(Number);
  const fecha = new Date(a, m - 1, d);
  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const hoyTexto = hoy();
  if (textoFecha === hoyTexto) return 'Hoy';
  const [ha, hm, hd] = hoyTexto.split('-').map(Number);
  const ayer = new Date(ha, hm - 1, hd - 1);
  if (textoFecha === aTextoFecha(ayer)) return 'Ayer';
  return `${dias[fecha.getDay()]}, ${d}`;
}
