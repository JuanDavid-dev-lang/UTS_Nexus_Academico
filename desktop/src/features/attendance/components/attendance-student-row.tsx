import { Check, FileCheck2, Send, Smartphone, X } from 'lucide-react';
import { Badge, Button } from '@/shared/ui';
import { Avatar } from '@/shared/ui/primitives';
import { MOTIVOS_EXCUSA, type Attendance } from '@/domain/schemas/attendance';
import type { Student } from '@/domain/schemas/students';
import type { EnlaceUniPlanner } from '@/domain/schemas/uniplanner';
import type { MarcaPendiente } from '@/domain/offline/outbox';
import { TEXTO_SIN_CONEXION } from '@/features/offline/requiere-conexion';
import type { DestinatarioAviso } from '@/features/uniplanner/components/notify-dialog';
import { formatPercent } from '@/shared/lib/format';
import { cn } from '@/shared/lib/cn';
import type { FaltaAJustificar } from './excusa-dialog';

interface AttendanceStudentRowProps {
  student: Student;
  /** `undefined` = sin marca para la fecha. */
  marked: boolean | undefined;
  /** Porcentaje acumulado del periodo (lo calcula el servidor). */
  rate: number | undefined;
  /** Registro ya guardado en el servidor para la fecha. */
  guardado: Attendance | undefined;
  /** Marca que aún está en la cola de envíos. */
  pendiente: MarcaPendiente | undefined;
  enLinea: boolean;
  canWrite: boolean;
  puedeJustificar: boolean;
  puenteActivo: boolean;
  enlace: EnlaceUniPlanner | undefined;
  onMark: (present: boolean) => void;
  onJustificar: (falta: FaltaAJustificar) => void;
  onAvisar: (destinatarios: DestinatarioAviso[]) => void;
}

/** Una fila de la lista: estado de la marca, insignias y el interruptor Presente/Ausente. */
export function AttendanceStudentRow({
  student,
  marked,
  rate,
  guardado,
  pendiente,
  enLinea,
  canWrite,
  puedeJustificar,
  puenteActivo,
  enlace,
  onMark,
  onJustificar,
  onAvisar,
}: AttendanceStudentRowProps) {
  // Solo se justifica una falta que ya está en el servidor: una que
  // sigue en la cola de envíos todavía no tiene registro.
  const faltaGuardada = marked === false && guardado && !guardado.present && !pendiente ? guardado : null;
  const etiquetaExcusa = faltaGuardada?.excusa
    ? MOTIVOS_EXCUSA.find((m) => m.value === faltaGuardada.excusa?.motivo)?.label
    : undefined;

  return (
    <li
      className={cn(
        // `flex-wrap`: en un teléfono el interruptor Presente/Ausente
        // se comía el ancho y el nombre quedaba en cero píxeles —se
        // veían el avatar y los botones, pero no a quién se marcaba—.
        'surface-card relative flex flex-wrap items-center gap-3 overflow-hidden p-3 pl-4 transition-colors duration-200',
        marked === true && 'border-success-border bg-success-soft/40',
        marked === false && 'border-danger-border bg-danger-soft/40',
      )}
    >
      {/*
        Franja del estado en el borde izquierdo. El tinte de fondo por
        sí solo se pierde: al 30% sobre blanco son unos pocos puntos
        de luminancia, y recorriendo treinta filas con la vista no se
        distingue una marcada de una sin marcar hasta leer el botón.
      */}
      {marked !== undefined ? (
        <span
          className={cn(
            'absolute inset-y-0 left-0 w-1',
            marked ? 'bg-success' : 'bg-danger',
          )}
          aria-hidden
        />
      ) : null}

      <Avatar name={student.fullName} src={student.photoUrl} size="sm" />

      <div className="flex min-w-[9rem] flex-1 flex-col">
        <span className="truncate text-body font-medium text-text">{student.fullName}</span>
        <span className="truncate tabular text-caption text-muted">
          {student.code}
        </span>
      </div>

      {pendiente ? (
        <Badge
          tone={pendiente?.fallida ? 'danger' : 'warning'}
          title={
            pendiente?.fallida
              ? 'El servidor rechazó esta marca: revisa la lista de envíos'
              : enLinea
                ? 'Enviando al servidor'
                : 'Guardada en este equipo; se envía al volver la conexión'
          }
        >
          {pendiente?.fallida ? 'Con error' : 'Pendiente'}
        </Badge>
      ) : null}

      {faltaGuardada?.excusa ? (
        <Badge tone="info" title={[etiquetaExcusa, faltaGuardada.excusa.detalle].filter(Boolean).join(' · ')}>
          <FileCheck2 aria-hidden className="size-3.5" />
          Justificada
        </Badge>
      ) : null}

      {faltaGuardada && puedeJustificar ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onJustificar({ registro: faltaGuardada, nombre: student.fullName })}
          disabled={!enLinea}
          title={enLinea ? 'Registrar la excusa de esta falta' : TEXTO_SIN_CONEXION}
        >
          <FileCheck2 aria-hidden />
          {faltaGuardada.excusa ? 'Ver excusa' : 'Excusa'}
        </Button>
      ) : null}

      {rate !== undefined ? (
        <Badge
          tone={rate >= 80 ? 'success' : rate >= 70 ? 'warning' : 'danger'}
          title="Asistencia acumulada en el periodo"
          className="tabular"
        >
          {formatPercent(rate)}
        </Badge>
      ) : null}

      {/*
        Estado en UniPlanner. La insignia no es decorativa: dice si
        pulsar "avisar" va a servir de algo. Sin ella, el docente
        manda un aviso a alguien que no tiene la app y se queda
        esperando una reacción que no puede llegar.
      */}
      {puenteActivo ? (() => {
        if (!enlace?.enlazado) {
          return (
            <Badge tone="neutral" title="Sin UniPlanner enlazado">
              <Smartphone aria-hidden className="size-3.5 opacity-50" />
              Sin app
            </Badge>
          );
        }
        const insignia = (
          <Badge
            tone={enlace.verificado ? 'success' : 'warning'}
            title={
              enlace.verificado
                ? 'Enlazado a UniPlanner y confirmado'
                : 'Enlazado a UniPlanner, sin confirmar por la institución'
            }
          >
            <Smartphone aria-hidden className="size-3.5" />
            {enlace.verificado ? 'UniPlanner' : 'Sin confirmar'}
          </Badge>
        );
        return (
          <div className="flex shrink-0 items-center gap-1.5">
            {/*
              Solo informa. Confirmar el enlace no es cosa del
              docente de un curso: el enlace es del estudiante con su
              universidad y vale para todas sus materias, así que lo
              confirma la institución en «Vínculos UniPlanner».
            */}
            {insignia}
            {canWrite ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  onAvisar([
                    {
                      studentId: student._id,
                      code: student.code,
                      fullName: student.fullName,
                      enlazado: true,
                      verificado: enlace.verificado,
                    },
                  ])
                }
                aria-label={`Avisar por UniPlanner a ${student.fullName}`}
                title="Avisar por UniPlanner"
              >
                <Send aria-hidden />
              </Button>
            ) : null}
          </div>
        );
      })() : null}

      {canWrite ? (
        /*
          Los dos botones van pegados dentro de un carril hundido: es
          un interruptor de dos posiciones, no dos acciones sueltas.
          Separados y ambos en `outline`, nada decía que elegir uno
          apagaba el otro, y no era raro pulsarlos en secuencia
          esperando que hicieran cosas distintas.
        */
        // En angosto baja a su propia línea y se estira: dos botones
        // de medio ancho se aciertan con el pulgar pasando lista.
        <div className="flex w-full shrink-0 items-center gap-1 rounded-lg bg-surface-sunken p-1 @xl:w-auto">
          <Button
            variant={marked === true ? 'primary' : 'ghost'}
            size="sm"
            className="flex-1 @xl:flex-none"
            onClick={() => onMark(true)}
            aria-pressed={marked === true}
            aria-label={`Marcar presente a ${student.fullName}`}
          >
            <Check aria-hidden />
            Presente
          </Button>
          <Button
            variant={marked === false ? 'danger' : 'ghost'}
            size="sm"
            className="flex-1 @xl:flex-none"
            onClick={() => onMark(false)}
            aria-pressed={marked === false}
            aria-label={`Marcar ausente a ${student.fullName}`}
          >
            <X aria-hidden />
            Ausente
          </Button>
        </div>
      ) : (
        <Badge tone={marked ? 'success' : marked === false ? 'danger' : 'neutral'}>
          {marked === true ? 'Presente' : marked === false ? 'Ausente' : 'Sin registro'}
        </Badge>
      )}
    </li>
  );
}
