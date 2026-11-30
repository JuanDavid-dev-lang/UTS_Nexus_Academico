import { useMemo } from 'react';
import { Search } from 'lucide-react';
import { Button, Card, DataTable, EmptyState, Input, SkeletonTable } from '@/shared/ui';
import type { UsuarioPersonal } from '@/domain/schemas/users';
import { columnasCuentas } from './columnas-supervision';

interface PestanaCuentasProps {
  query: string;
  onQuery: (valor: string) => void;
  roleFilter: string;
  onRoleFilter: (rol: string) => void;
  filtradas: UsuarioPersonal[];
  isPending: boolean;
  onPreview: (cuenta: UsuarioPersonal) => void;
}

/** Pestaña de cuentas: buscador, filtro por rol y tabla. */
export function PestanaCuentas({
  query: accQuery,
  onQuery: setAccQuery,
  roleFilter,
  onRoleFilter: setRoleFilter,
  filtradas: filteredAccounts,
  isPending,
  onPreview,
}: PestanaCuentasProps) {
  const accountColumns = useMemo(() => columnasCuentas(onPreview), [onPreview]);

  return (
      <div className="flex flex-col gap-4">
        <div className="surface-well flex flex-wrap items-center gap-3 p-3">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <Input
              value={accQuery}
              onChange={(e) => setAccQuery(e.target.value)}
              placeholder="Buscar cuenta por nombre, correo o programa…"
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['', 'ADMIN', 'COORDINATOR', 'PROFESSOR', 'SECRETARY', 'STUDENT'].map((r) => (
              <Button
                key={r || 'ALL'}
                variant={roleFilter === r ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setRoleFilter(r)}
              >
                {r ? r : 'Todos los roles'}
              </Button>
            ))}
          </div>
        </div>

        {isPending ? (
          <SkeletonTable rows={6} columns={4} />
        ) : filteredAccounts.length === 0 ? (
          <Card>
            <EmptyState
              title="Sin cuentas que coincidan"
              message="No se encontraron usuarios registrados con los filtros seleccionados."
            />
          </Card>
        ) : (
          <DataTable
            rows={filteredAccounts}
            columns={accountColumns}
            getRowId={(row) => row.id}
          />
        )}
      </div>
  );
}
