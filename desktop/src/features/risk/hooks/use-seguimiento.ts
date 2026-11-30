import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/core/api/query-keys';
import { analyticsRepository } from '@/infrastructure/repositories/insights.repository';
import { attendanceRepository } from '@/infrastructure/repositories/attendance.repository';
import { gradeRepository } from '@/infrastructure/repositories/grades.repository';
import { toast } from '@/state/toast.store';
import type { AccionSeguimiento } from '@/domain/schemas/risk';

export interface AlcanceSeguimiento {
  studentId: string;
  subjectId: string;
  period: string;
}

export function useSeguimientos(scope: AlcanceSeguimiento | null, period: string) {
  return useQuery({
    queryKey: queryKeys.analytics.seguimientos(scope ?? { studentId: '', subjectId: '', period }),
    queryFn: () => analyticsRepository.seguimientos(scope!),
    enabled: scope !== null,
  });
}

/** Las faltas del estudiante, la más reciente primero. */
export function useFaltasDelEstudiante(scope: AlcanceSeguimiento | null) {
  return useQuery({
    queryKey: queryKeys.attendance.list(scope ?? {}),
    queryFn: () => attendanceRepository.list(scope!),
    enabled: scope !== null,
    select: (items) =>
      items.filter((item) => !item.present).sort((a, b) => b.date.localeCompare(a.date)),
  });
}

/** El consolidado del estudiante en la materia; `null` si aún no hay notas. */
export function useConsolidadoDelEstudiante(
  scope: AlcanceSeguimiento | null,
  period: string,
  studentId: string | undefined,
) {
  return useQuery({
    queryKey: queryKeys.grades.consolidated({ ...scope, period }),
    queryFn: () => gradeRepository.consolidated({ ...scope!, period }),
    enabled: scope !== null,
    select: (data) => data.items.find((item) => item.studentId === studentId) ?? null,
  });
}

function useInvalidarAnalytics() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: [...queryKeys.analytics.seguimientosAll] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
  };
}

export function useAbrirSeguimiento(scope: AlcanceSeguimiento | null) {
  const invalidar = useInvalidarAnalytics();
  return useMutation({
    mutationFn: (input: { accion: AccionSeguimiento; nota: string }) =>
      analyticsRepository.crearSeguimiento({ ...scope!, ...input }),
    onSuccess() {
      invalidar();
      toast.success('Seguimiento abierto', 'Mañana te llegará el recordatorio de actualizarlo.');
    },
    onError(error) {
      toast.fromError(error, 'No se pudo abrir el seguimiento');
    },
  });
}

export function useCerrarSeguimiento() {
  const invalidar = useInvalidarAnalytics();
  return useMutation({
    mutationFn: (input: { id: string; resultado: 'BIEN' | 'NEGADO'; nota: string }) =>
      analyticsRepository.cerrarSeguimiento(input.id, {
        resultado: input.resultado,
        nota: input.nota,
      }),
    onSuccess(_data, variables) {
      invalidar();
      toast.success(
        variables.resultado === 'BIEN' ? 'Seguimiento cerrado: fue bien' : 'Quedó como acompañamiento negado',
      );
    },
    onError(error) {
      toast.fromError(error, 'No se pudo actualizar el seguimiento');
    },
  });
}
