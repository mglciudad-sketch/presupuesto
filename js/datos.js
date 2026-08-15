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
