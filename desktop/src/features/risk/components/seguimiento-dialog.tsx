import { Dialog, DialogContent } from '@/shared/ui';
import { usePeriodoActual } from '@/shared/hooks/use-periodo-actual';
import type { RiskItem } from '@/domain/schemas/risk';
import { can } from '@/core/auth/permissions';
import { useUserRole } from '@/state/session.store';
import {
  useAbrirSeguimiento,
  useCerrarSeguimiento,
  useConsolidadoDelEstudiante,
  useFaltasDelEstudiante,
  useSeguimientos,
} from '../hooks/use-seguimiento';
import { Veredicto, SeparadorRotulado } from './seguimiento-veredicto';
import { SeguimientoExpediente } from './seguimiento-expediente';
import { EpisodioFila } from './episodio-fila';
import { ActualizarPanel } from './actualizar-panel';
import { AbrirPanel } from './abrir-panel';

/**
 * Seguimiento de un estudiante en riesgo: su expediente y qué se hace con él.
 *
 * Reúne en un solo sitio lo que el docente necesita para decidir —qué días ha
 * faltado y qué notas lleva— y el acompañamiento como episodios: se abre uno
 * diciendo QUÉ se va a hacer (llamar, tutoría, charla), un día después llega
 * el recordatorio de actualizarlo, y se cierra con su resultado. BIEN si hubo
 * charla o solución; NEGADO si el estudiante no aceptó — y esa negativa queda
 * en el historial: reabrir después de un NEGADO pide confirmación explícita.
 *
 * El progreso (¿el riesgo bajó desde que se abrió?) lo mide el servidor
 * comparando niveles del motor canónico; aquí solo se muestra.
 */

export function SeguimientoDialog({
  row,
  onOpenChange,
}: {
  row: RiskItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  // Secretaría consulta el expediente pero no anota: el servidor respondería 403.
  const puedeIntervenir = can(useUserRole(), 'analytics.intervene');
  const period = usePeriodoActual();
  const scope = row
    ? { studentId: row.studentId, subjectId: row.subjectId, period }
    : null;

  const seguimientos = useSeguimientos(scope, period);
  const faltas = useFaltasDelEstudiante(scope);
  const consolidado = useConsolidadoDelEstudiante(scope, period, row?.studentId);
  const crear = useAbrirSeguimiento(scope);
  const cerrar = useCerrarSeguimiento();

  const datos = seguimientos.data;
  const abierto = datos?.items.find((item) => item.estado === 'EN_CURSO') ?? null;

  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      <DialogContent
        title={row ? `Seguimiento · ${row.fullName}` : 'Seguimiento'}
        // La nota y la asistencia salieron de aquí: ahora son el titular del
        // veredicto. Repetirlas en el subtítulo restaba peso a ese bloque.
        description={row ? row.code : undefined}
        className="max-w-2xl"
      >
        {row ? (
          <div className="flex flex-col gap-4">
            {/* ── El veredicto ───────────────────────────────────────── */}
            <Veredicto row={row} />

            <SeparadorRotulado>Lo que sustenta el nivel</SeparadorRotulado>

            <SeguimientoExpediente row={row} faltas={faltas} consolidado={consolidado} />

            {/* ── Historial de episodios ─────────────────────────────── */}
            {(datos?.items.length ?? 0) > 0 ? (
              <section className="flex flex-col gap-1.5">
                <h3 className="text-caption font-semibold text-text">Acompañamientos</h3>
                {datos!.items.map((episodio) => (
                  <EpisodioFila key={episodio._id} episodio={episodio} />
                ))}
              </section>
            ) : null}

            {/* ── Actualizar el abierto, o abrir uno nuevo ───────────── */}
            {!puedeIntervenir ? null : abierto ? (
              <ActualizarPanel
                episodio={abierto}
                progreso={datos?.progreso ?? null}
                nivelActual={datos?.nivelActual ?? 'BAJO'}
                enviando={cerrar.isPending}
                onCerrar={(resultado, nota) => cerrar.mutate({ id: abierto._id, resultado, nota })}
              />
            ) : (
              <AbrirPanel
                key={row.studentId}
                sugerirTutoria={row.cortesBajos.length > 0}
                huboNegado={datos?.huboNegado ?? false}
                enviando={crear.isPending}
                onCrear={(accion, nota) => crear.mutate({ accion, nota })}
              />
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

