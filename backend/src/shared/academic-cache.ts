import { computeAcademicRecords, type AcademicFilter, type AcademicRecord } from './academic.service.js';
import { alEmitirSync } from './socket.js';
import { crearCacheTtl } from './ttl-cache.js';

/**
 * Caché de 30 s de `computeAcademicRecords()` para el panel y la lista de
 * riesgo, que se piden en cada apertura de pantalla y en cada `sync:update`
 * de todos los docentes conectados. La agregación es la misma; lo que cambia
 * es cuántas veces se repite por minuto.
 *
 * Se vacía entera con cualquier `sync:update` de algo que entra en el cálculo
 * (notas, asistencia, matrícula, periodo…), así que en esta instancia nadie ve
 * un dato viejo tras un cambio. Con varias instancias, la que no recibió la
 * escritura puede tardar hasta el TTL en enterarse: es el límite aceptado.
 *
 * El resultado es **compartido** entre peticiones: quien lo reciba no puede
 * mutarlo (ni `sort` ni `splice` sobre el arreglo); se copia antes.
 */
const TTL_MS = 30_000;
const MAX_ENTRADAS = 200;

const ENTIDADES_DEL_CALCULO = new Set([
  'grade',
  'attendance',
  'enrollment',
  'gradeStructure',
  'period',
  'student',
  'subject',
  'group',
]);

function claveDeFiltro(filtro: AcademicFilter): string {
  return JSON.stringify([
    filtro.teacherId ?? null,
    filtro.studentId ?? null,
    filtro.subjectId ?? null,
    filtro.period ?? null,
    filtro.studentIds ? [...filtro.studentIds].sort() : null,
    filtro.subjectIds ? [...filtro.subjectIds].sort() : null,
  ]);
}

const cache = crearCacheTtl<AcademicFilter, readonly AcademicRecord[]>({
  calcular: computeAcademicRecords,
  serializar: claveDeFiltro,
  ttlMs: TTL_MS,
  maxEntradas: MAX_ENTRADAS,
});

alEmitirSync(payload => {
  const entidad = (payload as { entity?: unknown } | null)?.entity;
  if (typeof entidad === 'string' && ENTIDADES_DEL_CALCULO.has(entidad)) cache.vaciar();
});

export function registrosAcademicosCacheados(filtro: AcademicFilter): Promise<readonly AcademicRecord[]> {
  return cache.obtener(filtro);
}
