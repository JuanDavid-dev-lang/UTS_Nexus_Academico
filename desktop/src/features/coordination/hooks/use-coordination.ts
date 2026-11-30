import { useMutation, useQuery } from '@tanstack/react-query';
import { coordinationRepository } from '@/infrastructure/repositories/coordination.repository';
import { queryKeys } from '@/core/api/query-keys';
import { platform } from '@/core/platform/tauri';
import { toast } from '@/state/toast.store';
import type { FiltroCoordinacion } from '@/domain/schemas/coordination';

export function useProgramasCoordinacion() {
  return useQuery({
    queryKey: queryKeys.coordination.programas(),
    queryFn: () => coordinationRepository.programas(),
    staleTime: 5 * 60_000,
  });
}

export function useResumenCoordinacion(filtro: FiltroCoordinacion) {
  return useQuery({
    queryKey: queryKeys.coordination.resumen(filtro),
    queryFn: () => coordinationRepository.resumen(filtro),
  });
}

export function useMateriasCoordinacion(filtro: FiltroCoordinacion) {
  return useQuery({
    queryKey: queryKeys.coordination.materias(filtro),
    queryFn: () => coordinationRepository.materias(filtro),
  });
}

export function useDocentesCoordinacion(filtro: FiltroCoordinacion) {
  return useQuery({
    queryKey: queryKeys.coordination.docentes(filtro),
    queryFn: () => coordinationRepository.docentes(filtro),
  });
}

export function useGruposCoordinacion(filtro: FiltroCoordinacion) {
  return useQuery({
    queryKey: queryKeys.coordination.grupos(filtro),
    queryFn: () => coordinationRepository.grupos(filtro),
  });
}

export function useExportarCoordinacion(filtro: FiltroCoordinacion) {
  return useMutation({
    mutationFn: async () => {
      const blob = await coordinationRepository.exportar(filtro);
      const sufijo = filtro.programa ? `-${filtro.programa}` : '';
      const nombre = `UTS-coordinacion-${filtro.period || 'todos'}${sufijo}.xlsx`;
      return { path: await platform.files.saveDownload(nombre, blob), nombre };
    },
    onSuccess({ path, nombre }) {
      toast.withAction('success', 'Exportación lista', nombre, {
        label: 'Abrir carpeta',
        onClick: () => void platform.files.reveal(path),
      });
    },
    onError: (causa) => toast.fromError(causa, 'No se pudo exportar'),
  });
}
