import { useMemo } from 'react';
import { Search } from 'lucide-react';
import { Card, DataTable, EmptyState, Input, SkeletonTable } from '@/shared/ui';
import type { ProfesorAdmin } from '@/domain/schemas/academic';
import { columnasProfesores } from './columnas-supervision';

interface PestanaProfesoresProps {
  query: string;
  onQuery: (valor: string) => void;
  filtrados: ProfesorAdmin[];
  total: number;
  isPending: boolean;
  onPreview: (docente: ProfesorAdmin) => void;
}

/** Pestaña de docentes: buscador, contador y tabla. */
export function PestanaProfesores({
  query: profQuery,
  onQuery: setProfQuery,
  filtrados: filteredProfessors,
  total,
  isPending,
  onPreview,
}: PestanaProfesoresProps) {
  const professorColumns = useMemo(() => columnasProfesores(onPreview), [onPreview]);

  return (
      <div className="flex flex-col gap-4">
        <div className="surface-well flex flex-wrap items-center gap-3 p-3">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <Input
              value={profQuery}
              onChange={(e) => setProfQuery(e.target.value)}
              placeholder="Buscar docente por nombre, apellido, cédula o correo…"
              className="pl-9"
            />
          </div>
          <span className="text-caption text-muted">
            Mostrando {filteredProfessors.length} de {total} docentes
          </span>
        </div>

        {isPending ? (
          <SkeletonTable rows={6} columns={6} />
        ) : filteredProfessors.length === 0 ? (
          <Card>
            <EmptyState
              title="Sin profesores que coincidan"
              message="No se encontraron profesores registrados con ese criterio de búsqueda."
            />
          </Card>
        ) : (
          <DataTable
            rows={filteredProfessors}
            columns={professorColumns}
            getRowId={(row) => row._id}
          />
        )}
      </div>
  );
}
