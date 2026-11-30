import { AlertTriangle, BookOpen, GraduationCap, Users } from 'lucide-react';
import { Badge, Card, CardContent, ErrorState, SkeletonStatGrid, StatCard } from '@/shared/ui';
import type { useResumenCoordinacion } from '../hooks/use-coordination';
import { nota } from './formato-coordinacion';
import { contar } from '@/shared/lib/format';

/** Cifras de cabecera y, con más de una carrera a la vista, su desglose. */
export function ResumenCoordinacion({
  resumen,
}: {
  resumen: ReturnType<typeof useResumenCoordinacion>;
}) {
  const totales = resumen.data?.totales;

  return (
    <>
      {resumen.isPending ? (
        <SkeletonStatGrid />
      ) : resumen.isError ? (
        <ErrorState error={resumen.error} onRetry={() => void resumen.refetch()} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Materias"
            value={totales?.materias ?? 0}
            hint={contar(totales?.grupos ?? 0, 'grupo')}
            icon={BookOpen}
            tone="primary"
            index={0}
          />
          <StatCard
            label="Docentes"
            value={totales?.docentes ?? 0}
            hint="dictando en tus programas"
            icon={GraduationCap}
            tone="info"
            index={1}
          />
          <StatCard
            label="Estudiantes"
            value={totales?.estudiantes ?? 0}
            hint={`promedio ${nota(totales?.promedio ?? null)}`}
            icon={Users}
            tone="accent"
            index={2}
          />
          <StatCard
            label="En riesgo"
            value={totales?.enRiesgo ?? 0}
            hint={`${totales?.reprobando ?? 0} reprobando`}
            icon={AlertTriangle}
            tone={(totales?.enRiesgo ?? 0) > 0 ? 'warning' : 'success'}
            index={3}
          />
        </div>
      )}

      {/* Desglose por carrera: solo cuando hay más de una a la vista. */}
      {(resumen.data?.programas.length ?? 0) > 1 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {resumen.data!.programas.map((item) => (
            <Card key={item.id || item.nombre}>
              <CardContent className="flex flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-body font-semibold text-text">
                    {item.nombre}
                  </p>
                  <Badge tone={item.enRiesgo > 0 ? 'warning' : 'success'}>
                    {item.enRiesgo} en riesgo
                  </Badge>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-caption text-muted">
                  <div>
                    <dt>Materias</dt>
                    <dd className="text-body tabular-nums text-text">{item.materias}</dd>
                  </div>
                  <div>
                    <dt>Grupos</dt>
                    <dd className="text-body tabular-nums text-text">{item.grupos}</dd>
                  </div>
                  <div>
                    <dt>Docentes</dt>
                    <dd className="text-body tabular-nums text-text">{item.docentes}</dd>
                  </div>
                  <div>
                    <dt>Promedio</dt>
                    <dd className="text-body tabular-nums text-text">{nota(item.promedio)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
