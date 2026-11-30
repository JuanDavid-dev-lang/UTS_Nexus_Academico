import { Badge, Dialog, DialogContent, ErrorState, SkeletonList } from '@/shared/ui';
import type { Periodo } from '@/domain/schemas/administracion';
import { useFotografiaPeriodo } from '../hooks/use-periods';

/** Consolidado congelado al cierre. Se pide solo mientras el diálogo está abierto. */
export function FotografiaDialog({
  periodo,
  onClose,
}: {
  periodo: Periodo | null;
  onClose: () => void;
}) {
  const fotografia = useFotografiaPeriodo(periodo?.period ?? null);

  return (
    <Dialog open={Boolean(periodo)} onOpenChange={(abierto) => (abierto ? null : onClose())}>
      <DialogContent
        title={`Fotografía de ${periodo?.period ?? ''}`}
        description="Consolidado congelado en el momento del cierre. No se recalcula al abrirlo."
        className="max-w-3xl"
      >
        {fotografia.isPending ? <SkeletonList rows={6} /> : null}
        {fotografia.isError ? <ErrorState error={fotografia.error} /> : null}

        {fotografia.isSuccess ? (
          <div className="flex flex-col gap-2">
            <p className="text-caption text-muted">
              {fotografia.data.total} registro(s)
              {fotografia.data.hasMore ? ' · se muestran los primeros 100' : ''}
            </p>
            <div className="scrollbar-slim max-h-[50vh] overflow-y-auto">
              <table className="w-full text-caption">
                <thead className="sticky top-0 bg-surface text-left text-muted">
                  <tr>
                    <th className="p-2">Cédula</th>
                    <th className="p-2">Estudiante</th>
                    <th className="p-2 text-right">Final</th>
                    <th className="p-2 text-right">Asistencia</th>
                    <th className="p-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {fotografia.data.items.map((fila) => (
                    <tr key={fila._id} className="border-t border-border">
                      <td className="p-2 tabular-nums">{fila.code}</td>
                      <td className="p-2">{fila.fullName}</td>
                      <td className="p-2 text-right tabular-nums">{fila.notaFinal.toFixed(2)}</td>
                      <td className="p-2 text-right tabular-nums">
                        {fila.asistenciaPorcentaje.toFixed(1)}%
                      </td>
                      <td className="p-2">
                        <Badge tone={fila.aprobado ? 'success' : 'danger'}>
                          {fila.aprobado ? 'Aprobado' : 'Reprobado'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
