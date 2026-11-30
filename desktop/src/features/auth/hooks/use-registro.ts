import { useMutation, useQuery } from '@tanstack/react-query';
import { registroRepository } from '@/infrastructure/repositories/academic.repository';
import { queryKeys } from '@/core/api/query-keys';
import type { SolicitudRegistro } from '@/domain/schemas/academic';
import { toast } from '@/state/toast.store';

export function useCatalogoRegistro() {
  return useQuery({
    queryKey: queryKeys.registro.catalogo(),
    queryFn: () => registroRepository.catalogo(),
    retry: 1,
  });
}

export type CatalogoRegistro = NonNullable<ReturnType<typeof useCatalogoRegistro>['data']>;

/** Envía la solicitud; `onEnviada` recibe el mensaje que manda el servidor. */
export function useSolicitarRegistro(onEnviada: (mensaje: string) => void) {
  return useMutation({
    mutationFn: (payload: SolicitudRegistro) => registroRepository.solicitar(payload),
    onSuccess: ({ message }) => onEnviada(message),
    onError: (causa) => toast.fromError(causa, 'No se pudo enviar la solicitud'),
  });
}
