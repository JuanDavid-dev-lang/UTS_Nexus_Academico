import type { ComponenteNota, EscaneoNotas } from '@/domain/schemas/grades';
import type { GradesParseResult } from '@/domain/grades/parse-grades';
import type { NivelCoincidencia } from '@/domain/schemas/academic';

export const NOMBRE_COMPONENTE: Record<ComponenteNota, string> = {
  AUTOEVALUACION: 'Autoevaluación',
  PARCIALES: 'Parciales',
  TRABAJOS: 'Trabajos',
};

/** Etiqueta por defecto de lo que viene de Academusoft: dice de dónde salió la nota. */
export const ETIQUETA_ACADEMUSOFT = 'Academusoft';

export type FilaRevision = {
  key: string;
  studentId: string | null;
  code: string;
  nombre: string;
  nivel: NivelCoincidencia;
  confianza: number;
  /** Como texto: el docente corrige en la celda y se valida al confirmar. */
  scores: string[];
  avisos: string[];
};

export const NIVEL_BADGE: Record<
  NivelCoincidencia,
  { tono: 'success' | 'info' | 'warning' | 'danger'; texto: string }
> = {
  exacta: { tono: 'success', texto: 'Exacta' },
  probable: { tono: 'info', texto: 'Probable' },
  dudosa: { tono: 'warning', texto: 'Dudosa' },
  'sin-coincidencia': { tono: 'danger', texto: 'Sin asignar' },
};

export function parseCell(value: string): number | null | 'invalida' {
  const text = value.trim().replace(',', '.');
  if (!text) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return 'invalida';
  const numero = Number(text);
  return numero >= 0 && numero <= 5 ? numero : 'invalida';
}

function comoTexto(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

export function etiquetasPorDefecto(columnas: number): string[] {
  return Array.from({ length: Math.max(columnas, 1) }, (_, i) => `Nota ${i + 1}`);
}

/** Paso texto → revisión: cruza por cédula exacta contra los matriculados. */
export function filasDesdeTexto(
  parsed: GradesParseResult,
  matriculados: { _id: string; code: string; fullName: string }[],
): FilaRevision[] {
  const porCedula = new Map(matriculados.map((student) => [student.code, student]));
  const columnas = Math.max(parsed.columns, 1);

  return parsed.rows.map((row, index) => {
    const match = porCedula.get(row.code);
    return {
      key: `t-${index}`,
      studentId: match?._id ?? null,
      code: row.code,
      nombre: match?.fullName ?? row.fullName ?? '',
      nivel: match ? 'exacta' : 'sin-coincidencia',
      confianza: 1,
      scores: Array.from({ length: columnas }, (_, i) => comoTexto(row.scores[i])),
      avisos: match ? row.warnings : [...row.warnings, 'La cédula no está matriculada en este grupo.'],
    };
  });
}

/** Lo que propone el servidor al leer un archivo, como filas editables. */
export function filasDesdeLectura(lectura: EscaneoNotas): FilaRevision[] {
  const columnas = Math.max(lectura.columnas, 1);
  return lectura.filas.map((fila) => ({
    key: `s-${fila.indice}`,
    studentId: fila.studentId,
    code: fila.code ?? fila.cedulaLeida,
    nombre: fila.fullName ?? fila.nombreLeido,
    nivel: fila.nivel,
    confianza: fila.confianza,
    scores: Array.from({ length: columnas }, (_, i) => comoTexto(fila.notas[i])),
    avisos: fila.avisos,
  }));
}

export interface ResumenRevision {
  /** Con estudiante asignado pero coincidencia poco fiable. */
  dudosas: number;
  sinAsignar: number;
  celdasInvalidas: number;
  /** Filas con estudiante y al menos una nota válida. */
  importables: FilaRevision[];
}

export function resumirRevision(revision: FilaRevision[] | null): ResumenRevision {
  const filas = revision ?? [];
  return {
    dudosas: filas.filter(
      (fila) =>
        fila.studentId && (fila.confianza < 0.7 || fila.nivel === 'dudosa' || fila.nivel === 'probable'),
    ).length,
    sinAsignar: filas.filter((fila) => !fila.studentId).length,
    celdasInvalidas: filas.reduce(
      (total, fila) => total + fila.scores.filter((cell) => parseCell(cell) === 'invalida').length,
      0,
    ),
    importables: filas.filter(
      (fila) => fila.studentId && fila.scores.some((cell) => typeof parseCell(cell) === 'number'),
    ),
  };
}
