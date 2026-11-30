import type { AccionSeguimiento } from '@/domain/schemas/risk';

export const ACCIONES: { value: AccionSeguimiento; label: string }[] = [
  { value: 'LLAMADA', label: 'Llamar al estudiante' },
  { value: 'TUTORIA', label: 'Recomendar tutoría' },
  { value: 'CHARLA', label: 'Charla personal' },
  { value: 'OTRA', label: 'Otra acción' },
];

export const ACCION_LABEL: Record<AccionSeguimiento, string> = {
  LLAMADA: 'Llamada',
  TUTORIA: 'Tutoría',
  CHARLA: 'Charla',
  OTRA: 'Otra acción',
};

export const ESTADO_TONO = {
  EN_CURSO: 'info',
  BIEN: 'success',
  NEGADO: 'danger',
} as const;

export const ESTADO_LABEL = {
  EN_CURSO: 'En curso',
  BIEN: 'Fue bien',
  NEGADO: 'Acompañamiento negado',
} as const;

export const PROGRESO_TEXTO = {
  MEJORA: 'El riesgo va disminuyendo',
  IGUAL: 'El riesgo sigue igual',
  EMPEORA: 'El riesgo va aumentando',
} as const;
