/**
 * Display formatting.
 *
 * Every number the teacher reads passes through here, so a grade is rendered
 * the same way on the dashboard, in the grade sheet and in the AI panel.
 */

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const numberFormatter = new Intl.NumberFormat('es-CO');

/** Grades are on a 0.0-5.0 scale and always shown with two decimals. */
export function formatGrade(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(2);
}

/**
 * La cuenta de un promedio simple: «(4.10 + 3.50) ÷ 2».
 *
 * Sin el paréntesis, «4.10 + 3.50 ÷ 2» se lee con la precedencia de siempre
 * —se divide solo la última nota— y la cuenta escrita no da el resultado que
 * tiene al lado. Con una sola nota no hay suma que agrupar.
 */
export function formulaPromedio(notas: number[]): string {
  const suma = notas.map(formatGrade).join(' + ');
  return notas.length > 1 ? `(${suma}) ÷ ${notas.length}` : `${suma} ÷ ${notas.length}`;
}

/**
 * Cómo se nombra un grupo en una frase: «Grupo A194».
 *
 * Hay grupos cuyo nombre ya empieza por «Grupo» («Grupo A»): anteponerle la
 * palabra otra vez daba «Grupo Grupo A». Se compara sin mayúsculas ni tildes.
 */
export function etiquetaDeGrupo(nombre: string): string {
  const limpio = nombre.trim();
  const llano = limpio.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return /^grupo(\s|$)/.test(llano) ? limpio : `Grupo ${limpio}`;
}

export function formatPercent(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return numberFormatter.format(value);
}

/**
 * Cifra con su sustantivo en el número que toca: «1 materia», «3 materias».
 *
 * Escribir `${n} materias` a mano decía «1 materias» en cada instalación con
 * una sola materia, que es justo como se ve la aplicación el primer día.
 * Sin plural explícito se añade «s», que cubre casi todo el vocabulario de la
 * aplicación; las palabras que no lo siguen («columna de nota», «registro
 * nuevo») pasan su plural.
 */
export function contar(
  value: number | null | undefined,
  singular: string,
  plural: string = `${singular}s`,
): string {
  return `${formatCount(value)} ${value === 1 ? singular : plural}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date);
}

/** "hace 5 min", "ayer" - relative time reads faster in an activity feed. */
export function formatRelative(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'hace un momento';
  if (seconds < 3600) return `hace ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `hace ${Math.floor(seconds / 3600)} h`;
  if (seconds < 172800) return 'ayer';
  if (seconds < 604800) return `hace ${Math.floor(seconds / 86400)} días`;
  return formatDate(date);
}

/** Two-letter initials for avatars. */
export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
}

/** ISO date (yyyy-mm-dd) for <input type="date"> and API filters. */
export function toIsoDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Current academic period, e.g. "2026-1".
 *
 * UTS runs two periods per year, split at July.
 */
export function currentPeriod(now: Date = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() < 6 ? 1 : 2}`;
}

/**
 * Opciones de un selector de periodo: los recientes del calendario más el
 * vigente que decidió el servidor, sin repetir y del más nuevo al más viejo.
 *
 * El vigente puede no estar entre los recientes —en diciembre el servidor ya
 * puede decir `2027-1` si la administración fijó su inicio—, y un `<select>`
 * cuyo valor no está entre sus opciones enseña la primera y miente.
 */
export function opcionesDePeriodo(vigente: string, count = 6, now: Date = new Date()): string[] {
  const todos = new Set([vigente, ...recentPeriods(count, now)]);
  return [...todos].sort((a, b) => {
    const [anioA = 0, cicloA = 0] = a.split('-').map(Number);
    const [anioB = 0, cicloB = 0] = b.split('-').map(Number);
    return anioB - anioA || cicloB - cicloA;
  });
}

/** Recent periods, newest first - used to populate period selectors. */
export function recentPeriods(count = 6, now: Date = new Date()): string[] {
  const periods: string[] = [];
  let year = now.getFullYear();
  let half = now.getMonth() < 6 ? 1 : 2;

  for (let index = 0; index < count; index += 1) {
    periods.push(`${year}-${half}`);
    if (half === 1) {
      half = 2;
      year -= 1;
    } else {
      half = 1;
    }
  }
  return periods;
}
