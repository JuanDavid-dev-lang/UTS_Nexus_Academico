import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import { Card, CardContent, CardHeaderRow, ErrorState, Skeleton } from '@/shared/ui';
import { usePendingGrades } from '@/features/grades/hooks/use-grades';
import { contar } from '@/shared/lib/format';

/** Cuántas materias caben antes de mandar a Notas. */
const MAX_MATERIAS = 5;

/**
 * Lo que falta por calificar, por materia, en el periodo del panel.
 *
 * Sustituye a la gráfica de barras de aprobados, reprobados y en riesgo, que
 * repetía las tres cifras de las tarjetas de encima. Esto, en cambio, es algo
 * que el panel no decía y que se pregunta cada semana: «¿qué me falta?». Las
 * cuentas son las del servidor (`GET /grades/pendientes`); aquí solo se ordena
 * y se pinta.
 */
export function PorCalificarCard({ period }: { period: string }) {
  const navigate = useNavigate();
  const pendientes = usePendingGrades(period);

  const conFaltantes = (pendientes.data ?? [])
    .filter((materia) => materia.faltan > 0)
    .sort((a, b) => b.faltan - a.faltan);
  const visibles = conFaltantes.slice(0, MAX_MATERIAS);
  const mayor = visibles[0]?.faltan ?? 0;

  return (
    <Card className="flex flex-col">
      <CardHeaderRow
        title="Por calificar"
        description={`Notas que faltan en ${period}, por materia`}
        actions={
          <button
            type="button"
            onClick={() => navigate('/notas')}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-caption font-semibold text-text hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ir a Notas
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        }
      />
      <CardContent className="flex-1">
        {pendientes.isPending ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : pendientes.isError ? (
          <ErrorState error={pendientes.error} onRetry={() => void pendientes.refetch()} />
        ) : visibles.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-border px-4 py-3">
            <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
            <span className="text-body text-text">Todo calificado en {period}.</span>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {visibles.map((materia) => (
              <li key={materia.subjectId} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-body font-medium text-text">
                    {materia.name}
                    <span className="ml-2 text-caption font-normal text-subtle">{materia.code}</span>
                  </span>
                  <span className="shrink-0 text-caption font-semibold tabular text-text">
                    {contar(materia.faltan, 'nota', 'notas')}
                  </span>
                </div>
                {/* Longitud relativa a la materia con más pendientes: compara
                    materias entre sí, no es una proporción de nada. */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${mayor > 0 ? Math.max(6, (materia.faltan / mayor) * 100) : 0}%` }}
                  />
                </div>
              </li>
            ))}
            {conFaltantes.length > visibles.length ? (
              <li className="flex items-center gap-2 text-caption text-muted">
                <ClipboardList className="size-3.5" aria-hidden />Y{' '}
                {contar(conFaltantes.length - visibles.length, 'materia más', 'materias más')} en Notas
              </li>
            ) : null}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
