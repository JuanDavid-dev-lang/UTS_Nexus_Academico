import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/core/api/query-keys';
import { usersRepository } from '@/infrastructure/repositories/coordination.repository';
import { professorAdminRepository } from '@/infrastructure/repositories/professors.repository';
import { subjectRepository } from '@/infrastructure/repositories/subjects.repository';

/** Todas las cuentas del personal. Bajo la raíz `users` para que `sync:update` la invalide. */
export function useCuentasSupervision(habilitado: boolean) {
  return useQuery({
    queryKey: queryKeys.users.supervision(),
    queryFn: () => usersRepository.list(),
    enabled: habilitado,
  });
}

export function useDocentesSupervision(habilitado: boolean) {
  return useQuery({
    queryKey: queryKeys.professors.supervision(),
    queryFn: () => professorAdminRepository.list(),
    enabled: habilitado,
  });
}

/** La misma clave que el resto de pantallas: comparte caché, no repite la petición. */
export function useMateriasSupervision(habilitado: boolean) {
  return useQuery({
    queryKey: queryKeys.subjects.list(),
    queryFn: () => subjectRepository.list(),
    enabled: habilitado,
  });
}
