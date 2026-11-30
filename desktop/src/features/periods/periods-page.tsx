import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, PageContainer, PageHeader, SkeletonList } from '@/shared/ui';
import { useUserRole } from '@/state/session.store';
import { can } from '@/core/auth/permissions';
import type { Periodo } from '@/domain/schemas/administracion';
import { opcionesPeriodoActual } from '@/shared/hooks/use-periodo-actual';
import { usePeriodosList } from './hooks/use-periods';
import { PeriodoCard } from './components/periodo-card';
import { SemestreVigente } from './components/semestre-vigente';
import { CierreDialog } from './components/cierre-dialog';
import { ReaperturaDialog } from './components/reapertura-dialog';
import { FotografiaDialog } from './components/fotografia-dialog';

/**
 * Cierre oficial de periodos académicos.
 *
 * Cerrar un semestre bloquea las notas, la asistencia y las matrículas de toda
 * la institución y congela una fotografía definitiva. Esta pantalla existe para
 * que esa operación sea explícita, con su progreso a la vista y su
 * responsable anotado — no un botón que «hace algo» y devuelve un tic verde.
 */
export default function PeriodsPage() {
  const role = useUserRole();
  const puedeCerrar = can(role, 'periods.close');
  const puedeReabrir = can(role, 'periods.reopen');

  const [seleccionado, setSeleccionado] = useState<Periodo | null>(null);
  const [reabriendo, setReabriendo] = useState<Periodo | null>(null);
  const [confirmandoCierre, setConfirmandoCierre] = useState<Periodo | null>(null);

  const listado = usePeriodosList();
  const actual = useQuery(opcionesPeriodoActual);
  const periodos = listado.data ?? [];
  const vigente = actual.data?.period ?? null;

  return (
    <PageContainer>
      <PageHeader
        title="Periodos académicos"
        subtitle="Cerrar un semestre bloquea notas, asistencia y matrículas, y congela el consolidado oficial."
      />

      <SemestreVigente actual={actual.data ?? null} editable={puedeCerrar} />

      {listado.isPending ? <SkeletonList rows={4} /> : null}
      {listado.isError ? (
        <ErrorState error={listado.error} onRetry={() => void listado.refetch()} />
      ) : null}

      {listado.isSuccess && periodos.length === 0 ? (
        <EmptyState
          title="Sin periodos"
          message="Aparecerán en cuanto existan notas o matrículas con un semestre asignado."
        />
      ) : null}

      <div className="flex flex-col gap-3">
        {periodos.map((periodo) => (
          <PeriodoCard
            key={periodo.period}
            periodo={periodo}
            vigente={vigente}
            puedeCerrar={puedeCerrar}
            puedeReabrir={puedeReabrir}
            onVerFotografia={setSeleccionado}
            onReabrir={setReabriendo}
            onCerrar={setConfirmandoCierre}
          />
        ))}
      </div>

      <CierreDialog periodo={confirmandoCierre} onClose={() => setConfirmandoCierre(null)} />
      <ReaperturaDialog periodo={reabriendo} onClose={() => setReabriendo(null)} />
      <FotografiaDialog periodo={seleccionado} onClose={() => setSeleccionado(null)} />
    </PageContainer>
  );
}
