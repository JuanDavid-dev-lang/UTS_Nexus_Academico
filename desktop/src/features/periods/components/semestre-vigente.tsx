import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button, Card, CardContent, Dialog, DialogContent, DialogFooter, Field, Input } from '@/shared/ui';
import type { PeriodoActual } from '@/domain/schemas/administracion';
import { useConfigurarFechas } from '../hooks/use-periods';
import { dia, siguientePeriodo } from './formato-periodos';

/**
 * Qué semestre corre hoy y de dónde lo saca el servidor.
 *
 * Es el semestre con el que abren Notas, Asistencia, Reportes y Materias en
 * los tres clientes, así que se enseña arriba y con su origen: un semestre
 * deducido del calendario cuando la universidad ya fijó otras fechas es
 * exactamente el error que nadie ve hasta que una lista sale vacía. ADMIN
 * puede preparar aquí el siguiente semestre con sus fechas antes de que
 * empiece.
 */
export function SemestreVigente({
  actual,
  editable,
}: {
  actual: PeriodoActual | null;
  editable: boolean;
}) {
  const [preparando, setPreparando] = useState(false);
  const [clave, setClave] = useState('');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');

  const crear = useConfigurarFechas({
    mensajeExito: () => `Semestre ${clave.trim()} preparado`,
    mensajeError: 'No se pudo preparar el semestre',
    onExito: () => setPreparando(false),
  });

  const claveValida = /^\d{4}-[1-4]$/.test(clave.trim());
  const rangoValido = !inicio || !fin || inicio <= fin;

  return (
    <Card className="mb-3">
      <CardContent className="flex flex-wrap items-center gap-3 p-4">
        <CalendarClock className="size-4 shrink-0 text-muted" aria-hidden />
        <p className="min-w-0 flex-1 text-caption text-muted">
          <span className="font-semibold text-text">
            Semestre vigente: {actual ? actual.period : '…'}
          </span>
          {actual?.startsOn && actual.endsOn
            ? ` · del ${dia(actual.startsOn)} al ${dia(actual.endsOn)}`
            : ''}
          {actual
            ? actual.origen === 'configurado'
              ? ' · según las fechas que puso la administración.'
              : ' · según el calendario por defecto (enero–junio, julio–diciembre).'
            : ''}{' '}
          Es el semestre con el que abren las pantallas en todas las aplicaciones.
        </p>
        {editable ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setClave(actual ? siguientePeriodo(actual.period) : '');
              setInicio('');
              setFin('');
              setPreparando(true);
            }}
          >
            Preparar semestre
          </Button>
        ) : null}
      </CardContent>

      <Dialog open={preparando} onOpenChange={setPreparando}>
        <DialogContent
          title="Preparar un semestre"
          description="Crea el periodo con sus fechas antes de que empiece. Si ya existe, solo cambian las fechas que escribas."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Periodo" hint="AAAA-N, por ejemplo 2027-1">
              {(props) => <Input {...props} value={clave} onChange={(e) => setClave(e.target.value)} />}
            </Field>
            <Field label="Primer día">
              {(props) => (
                <Input {...props} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              )}
            </Field>
            <Field label="Último día">
              {(props) => (
                <Input {...props} type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
              )}
            </Field>
          </div>
          {!rangoValido ? (
            <p className="text-caption font-medium text-danger">
              El primer día no puede ser posterior al último.
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPreparando(false)}>
              Cancelar
            </Button>
            <Button
              loading={crear.isPending}
              disabled={!claveValida || !rangoValido}
              onClick={() =>
                crear.mutate({
                  period: clave.trim(),
                  fechas: { startsOn: inicio || null, endsOn: fin || null },
                })
              }
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
