import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button, Field, Input } from '@/shared/ui';
import type { Periodo } from '@/domain/schemas/administracion';
import { useConfigurarFechas } from '../hooks/use-periods';
import { dia } from './formato-periodos';

/**
 * Primer y último día del semestre.
 *
 * Los dos deciden qué semestre corre (`GET /periods/current`). El último es
 * además el de las notas de habilitación del acuerdo del Consejo Académico:
 * hasta ese día queda fijo el enlace de UniPlanner de quien marca asistencia
 * por QR, para que nadie cambie su código por el de un compañero a mitad de
 * semestre. Sin fecha propia se usa la de por defecto, y se dice cuál es: una
 * fecha que se aplica sin que se vea es una que nadie revisa.
 */
export function FechasDelSemestre({
  periodo,
  editable,
}: {
  periodo: Periodo;
  editable: boolean;
}) {
  const inicioVigente = periodo.startsOn ?? periodo.startsOnPorDefecto;
  const finVigente = periodo.endsOn ?? periodo.endsOnPorDefecto;
  const [editando, setEditando] = useState(false);
  const [inicio, setInicio] = useState(inicioVigente ?? '');
  const [fin, setFin] = useState(finVigente ?? '');

  const guardar = useConfigurarFechas({
    mensajeExito: 'Fechas del semestre guardadas',
    mensajeError: 'No se pudieron guardar las fechas',
    onExito: () => setEditando(false),
  });
  const guardarFechas = (fechas: { startsOn?: string | null; endsOn?: string | null }) =>
    guardar.mutate({ period: periodo.period, fechas });

  const rangoValido = !inicio || !fin || inicio <= fin;
  const configuradas = Boolean(periodo.startsOn || periodo.endsOn);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-sunken px-3 py-2">
      <CalendarClock className="size-4 shrink-0 text-muted" aria-hidden />
      {editando ? (
        <>
          <Field label="Primer día del semestre" className="w-52">
            {(props) => (
              <Input {...props} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            )}
          </Field>
          <Field label="Último día del semestre" className="w-52">
            {(props) => (
              <Input {...props} type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
            )}
          </Field>
          <div className="flex flex-wrap gap-2 self-end">
            <Button
              size="sm"
              loading={guardar.isPending}
              disabled={!inicio || !fin || !rangoValido}
              onClick={() => guardarFechas({ startsOn: inicio, endsOn: fin })}
            >
              Guardar
            </Button>
            {configuradas ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={guardar.isPending}
                onClick={() => guardarFechas({ startsOn: null, endsOn: null })}
              >
                Usar las de por defecto
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" disabled={guardar.isPending} onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
          {!rangoValido ? (
            <p className="w-full text-caption font-medium text-danger">
              El primer día no puede ser posterior al último.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="min-w-0 flex-1 text-caption text-muted">
            <span className="font-semibold text-text">
              {inicioVigente && finVigente
                ? `Del ${dia(inicioVigente)} al ${dia(finVigente)}`
                : finVigente
                  ? `Último día: ${dia(finVigente)}`
                  : 'Sin fechas'}
            </span>
            {configuradas
              ? ' · del acuerdo académico.'
              : finVigente
                ? ' · fechas por defecto; pon las del acuerdo del Consejo Académico.'
                : ' · periodo sin calendario: el enlace de UniPlanner queda fijo 30 días desde cada asistencia.'}{' '}
            Hasta el último día, quien marque asistencia por QR no puede cambiar su enlace de UniPlanner.
          </p>
          {editable ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                // Parte de las fechas en vigor, no de las últimas que se escribieron:
                // tras «usar las de por defecto» el campo enseñaba las anteriores.
                setInicio(inicioVigente ?? '');
                setFin(finVigente ?? '');
                setEditando(true);
              }}
            >
              Cambiar
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
