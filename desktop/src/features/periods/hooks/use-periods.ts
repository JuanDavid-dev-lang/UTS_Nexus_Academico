import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { periodosRepository } from '@/infrastructure/repositories/administracion.repository';
import { queryKeys } from '@/core/api/query-keys';
import { toast } from '@/state/toast.store';

/** Marca como caducado todo lo que cuelga de `periods`. */
export function useInvalidarPeriodos() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: [...queryKeys.periods.all] });
}

export function usePeriodosList() {
  return useQuery({
    queryKey: queryKeys.periods.list(),
    queryFn: () => periodosRepository.list(),
    /**
     * Mientras hay un cierre en marcha se refresca solo.
     *
     * El cierre puede tardar minutos y el progreso vive en el servidor; sin
     * esto, la barra se quedaría clavada donde estaba cuando se abrió la
     * pantalla y quien la mirara concluiría que se colgó.
     */
    refetchInterval: (consulta) =>
      (consulta.state.data ?? []).some((registro) => registro.state === 'CLOSING') ? 3_000 : false,
  });
}

export function useFotografiaPeriodo(period: string | null) {
  return useQuery({
    queryKey: queryKeys.periods.snapshot(period ?? '', { limit: 100 }),
    queryFn: () => periodosRepository.fotografia(period!, { limit: 100 }),
    enabled: Boolean(period),
  });
}

export function useCerrarPeriodo(onExito: () => void) {
  const invalidar = useInvalidarPeriodos();
  return useMutation({
    mutationFn: (period: string) => periodosRepository.cerrar(period),
    onSuccess(resultado) {
      invalidar();
      onExito();
      toast.success(
        resultado.reanudado ? 'Cierre retomado y terminado' : 'Periodo cerrado',
        `${resultado.registros} registro(s) en la fotografía oficial.`,
      );
    },
    onError: (causa) => toast.fromError(causa, 'No se pudo cerrar el periodo'),
  });
}

export function useAbortarCierre() {
  const invalidar = useInvalidarPeriodos();
  return useMutation({
    mutationFn: (period: string) => periodosRepository.abortarCierre(period),
    onSuccess() {
      invalidar();
      toast.success('Cierre abortado', 'El periodo vuelve a admitir cambios.');
    },
    onError: (causa) => toast.fromError(causa, 'No se pudo abortar'),
  });
}

export function useReabrirPeriodo(onExito: () => void) {
  const invalidar = useInvalidarPeriodos();
  return useMutation({
    mutationFn: ({ period, razon }: { period: string; razon: string }) =>
      periodosRepository.reabrir(period, razon),
    onSuccess() {
      invalidar();
      onExito();
      toast.success('Periodo reabierto', 'La fotografía anterior se conserva con su traza.');
    },
    onError: (causa) => toast.fromError(causa, 'No se pudo reabrir'),
  });
}

/** Fechas de un semestre; también crea el periodo si no existe. */
export function useConfigurarFechas(opciones: {
  mensajeExito: string | (() => string);
  mensajeError: string;
  onExito: () => void;
}) {
  const invalidar = useInvalidarPeriodos();
  return useMutation({
    mutationFn: (vars: {
      period: string;
      fechas: { startsOn?: string | null; endsOn?: string | null };
    }) => periodosRepository.configurarFechas(vars.period, vars.fechas),
    onSuccess() {
      toast.success(
        typeof opciones.mensajeExito === 'function' ? opciones.mensajeExito() : opciones.mensajeExito,
      );
      opciones.onExito();
      invalidar();
    },
    onError: (causa) => toast.fromError(causa, opciones.mensajeError),
  });
}
