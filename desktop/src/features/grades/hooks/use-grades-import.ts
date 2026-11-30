import { useMutation, useQueryClient } from '@tanstack/react-query';
import { gradeImportRepository } from '@/infrastructure/repositories/academic.repository';
import { queryKeys } from '@/core/api/query-keys';
import { toast } from '@/state/toast.store';
import type { EscaneoNotas } from '@/domain/schemas/grades';

/** Escritura de la importación, ya revisada por el docente. */
export function useImportarNotas(onExito: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof gradeImportRepository.bulk>[0]) =>
      gradeImportRepository.bulk(input),
    onSuccess(result) {
      void queryClient.invalidateQueries({ queryKey: [...queryKeys.grades.all] });
      if (result.actualizadas > 0) {
        toast.warning(
          `${result.creadas} notas creadas, ${result.actualizadas} sobrescritas`,
          'Las sobrescritas tenían ya una nota con la misma etiqueta en este corte.',
        );
      } else {
        toast.success(`${result.creadas} notas creadas`, 'El consolidado ya las incluye.');
      }
      onExito();
    },
    onError(error) {
      toast.fromError(error, 'No se pudo importar');
    },
  });
}

/** Lectura de Excel, PDF o foto: el servidor propone, nada se escribe. */
export function useLeerArchivoNotas(onLectura: (lectura: EscaneoNotas) => void) {
  return useMutation({
    mutationFn: (input: { groupId: string; archivo: File }) => gradeImportRepository.scan(input),
    onSuccess: onLectura,
    onError: (error) => toast.fromError(error, 'No se pudo leer el archivo'),
  });
}
