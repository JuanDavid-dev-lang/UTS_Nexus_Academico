import { Archive, Lock, RotateCcw, XCircle } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Progress,
  StatCard,
} from '@/shared/ui';
import type { Periodo } from '@/domain/schemas/administracion';
import { useAbortarCierre, useCerrarPeriodo } from '../hooks/use-periods';
import { ESTADO, fecha } from './formato-periodos';
import { FechasDelSemestre } from './fechas-del-semestre';

interface PeriodoCardProps {
  periodo: Periodo;
  vigente: string | null;
  puedeCerrar: boolean;
  puedeReabrir: boolean;
  onVerFotografia: (periodo: Periodo) => void;
  onReabrir: (periodo: Periodo) => void;
  onCerrar: (periodo: Periodo) => void;
}

/** Una tarjeta por semestre: estado, acciones, fechas, progreso del cierre y resumen. */
export function PeriodoCard({
  periodo,
  vigente,
  puedeCerrar,
  puedeReabrir,
  onVerFotografia,
  onReabrir,
  onCerrar,
}: PeriodoCardProps) {
  const presentacion = ESTADO[periodo.state];
  const enCurso = periodo.state === 'CLOSING';
  // Retomar el cierre no cierra ningún diálogo: no hay nada que cerrar.
  const retomar = useCerrarPeriodo(() => undefined);
  const abortar = useAbortarCierre();

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="flex flex-wrap items-center gap-2">
            {periodo.period}
            <Badge tone={presentacion.tono}>
              <presentacion.Icono
                className={enCurso ? 'size-3.5 animate-spin' : 'size-3.5'}
                aria-hidden
              />
              {presentacion.texto}
            </Badge>
            {periodo.period === vigente ? <Badge tone="success">Vigente</Badge> : null}
            {periodo.implicito ? (
              <Badge tone="neutral" title="Existe por los datos, todavía sin registro propio.">
                Histórico
              </Badge>
            ) : null}
            {periodo.reaperturas > 0 ? (
              <Badge tone="warning">
                {periodo.reaperturas} reapertura{periodo.reaperturas === 1 ? '' : 's'}
              </Badge>
            ) : null}
          </CardTitle>
          <CardDescription>
            {periodo.state === 'CLOSED'
              ? `Cerrado el ${fecha(periodo.closedAt)} · fotografía v${periodo.snapshotVersion}`
              : periodo.state === 'CLOSING'
                ? `Cierre iniciado el ${fecha(periodo.closingStartedAt)}`
                : 'Admite cambios académicos con normalidad.'}
          </CardDescription>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {periodo.state === 'CLOSED' ? (
            <>
              <Button variant="ghost" onClick={() => onVerFotografia(periodo)}>
                <Archive className="size-4" aria-hidden />
                Ver fotografía
              </Button>
              {puedeReabrir ? (
                <Button variant="ghost" onClick={() => onReabrir(periodo)}>
                  <RotateCcw className="size-4" aria-hidden />
                  Reabrir
                </Button>
              ) : null}
            </>
          ) : null}

          {periodo.state === 'OPEN' && puedeCerrar ? (
            <Button onClick={() => onCerrar(periodo)}>
              <Lock className="size-4" aria-hidden />
              Cerrar periodo
            </Button>
          ) : null}

          {periodo.state === 'CLOSING' && puedeCerrar ? (
            <>
              <Button loading={retomar.isPending} onClick={() => retomar.mutate(periodo.period)}>
                Retomar cierre
              </Button>
              {puedeReabrir ? (
                <Button
                  variant="ghost"
                  loading={abortar.isPending}
                  onClick={() => abortar.mutate(periodo.period)}
                >
                  <XCircle className="size-4" aria-hidden />
                  Abortar
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        <FechasDelSemestre periodo={periodo} editable={puedeCerrar} />
      </CardContent>

      {enCurso || periodo.progresoDetalle.total > 0 ? (
        <CardContent className="flex flex-col gap-2">
          <Progress value={periodo.progreso} />
          <p className="text-caption text-muted">
            {periodo.progresoDetalle.done} de {periodo.progresoDetalle.total} registros ·{' '}
            {periodo.progreso}%
          </p>
          {periodo.progresoDetalle.lastError ? (
            <p className="text-caption font-medium text-danger">
              Último error: {periodo.progresoDetalle.lastError}
            </p>
          ) : null}
        </CardContent>
      ) : null}

      {periodo.state === 'CLOSED' && Object.keys(periodo.snapshotSummary).length > 0 ? (
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Registros"
            value={periodo.snapshotSummary.registros ?? 0}
            hint="Estudiante × materia"
          />
          <StatCard label="Aprobados" value={periodo.snapshotSummary.aprobados ?? 0} tone="success" />
          <StatCard label="Reprobados" value={periodo.snapshotSummary.reprobados ?? 0} tone="danger" />
          <StatCard
            label="Promedio general"
            value={(periodo.snapshotSummary.promedioGeneral ?? 0).toFixed(2)}
            tone="info"
          />
        </CardContent>
      ) : null}
    </Card>
  );
}
