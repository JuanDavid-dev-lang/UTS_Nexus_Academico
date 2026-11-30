import { CalendarX } from 'lucide-react';
import { formatDate, formatGrade } from '@/shared/lib/format';
import type { RiskItem } from '@/domain/schemas/risk';
import type {
  useConsolidadoDelEstudiante,
  useFaltasDelEstudiante,
} from '../hooks/use-seguimiento';

interface SeguimientoExpedienteProps {
  row: RiskItem;
  faltas: ReturnType<typeof useFaltasDelEstudiante>;
  consolidado: ReturnType<typeof useConsolidadoDelEstudiante>;
}

/** Expediente mínimo para decidir: qué días faltó y qué notas lleva. */
export function SeguimientoExpediente({ row, faltas, consolidado }: SeguimientoExpedienteProps) {
  return (
        <div className="grid gap-3 @lg:grid-cols-2">
          <section className="rounded-lg border border-border bg-surface-alt/50 p-3">
            <h3 className="mb-1.5 flex items-center gap-1.5 text-caption font-semibold text-text">
              <CalendarX className="size-3.5 text-warning" aria-hidden />
              Días que ha faltado ({row.missed})
            </h3>
            {faltas.isPending ? (
              <p className="text-caption text-muted">Cargando…</p>
            ) : (faltas.data?.length ?? 0) === 0 ? (
              <p className="text-caption text-muted">Sin faltas registradas.</p>
            ) : (
              <ul className="flex max-h-28 flex-col gap-0.5 overflow-y-auto">
                {faltas.data!.slice(0, 12).map((falta) => (
                  <li key={falta._id} className="text-caption tabular-nums text-text">
                    {formatDate(falta.date)}
                  </li>
                ))}
                {faltas.data!.length > 12 ? (
                  <li className="text-caption text-muted">…y {faltas.data!.length - 12} más</li>
                ) : null}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface-alt/50 p-3">
            <h3 className="mb-1.5 text-caption font-semibold text-text">Notas que lleva</h3>
            {consolidado.isPending ? (
              <p className="text-caption text-muted">Cargando…</p>
            ) : consolidado.data ? (
              <ul className="flex flex-col gap-0.5">
                {consolidado.data.cortes.map((corte) => (
                  <li key={corte.corte} className="flex justify-between text-caption text-text">
                    <span>
                      Corte {corte.corte}
                      {corte.completo ? '' : ' (incompleto)'}
                    </span>
                    <span className="tabular-nums">{formatGrade(corte.nota)}</span>
                  </li>
                ))}
                <li className="mt-0.5 flex justify-between border-t border-border pt-1 text-caption font-semibold text-text">
                  <span>Final parcial</span>
                  <span className="tabular-nums">
                    {formatGrade(consolidado.data.notaFinal)}
                  </span>
                </li>
              </ul>
            ) : (
              <p className="text-caption text-muted">Todavía sin notas registradas.</p>
            )}
          </section>
        </div>
  );
}
