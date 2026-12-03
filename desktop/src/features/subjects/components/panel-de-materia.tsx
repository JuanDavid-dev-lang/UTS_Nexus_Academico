import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Pencil,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import type { Subject } from '@/domain/schemas/academic';
import { can, type Capability } from '@/core/auth/permissions';
import { esWeb } from '@/core/platform/tauri';
import { rutaEnWeb } from '@/domain/platform/web-access';
import { useUserRole } from '@/state/session.store';
import { useGroups } from '@/features/subjects/hooks/use-subjects';
import { useConsolidated } from '@/features/grades/hooks/use-grades';
import { ExportButton } from '@/features/reports/components/export-button';
import { Button, Dialog, DialogContent } from '@/shared/ui';
import { cn } from '@/shared/lib/cn';
import { contar } from '@/shared/lib/format';

type Herramienta = {
  titulo: string;
  detalle: string;
  Icono: LucideIcon;
  /** Pantalla a la que lleva, o la acción si se resuelve aquí mismo. */
  ruta?: string;
  accion?: () => void;
  capacidad: Capability;
  /** La pantalla de destino lee `?materia=&periodo=` y abre con ella elegida. */
  conMateria?: boolean;
};

type Props = {
  subject: Subject | null;
  onClose: () => void;
  onEstudiantes: (subject: Subject) => void;
  onEditar: (subject: Subject) => void;
  onEliminar: (subject: Subject) => void;
};

/**
 * Todo lo que se hace con una materia, en una sola ventana: sus cifras, sus
 * herramientas de clase y seguimiento, y los exportes.
 *
 * Las cifras son las del consolidado del servidor (`resumen`): aquí no se
 * calcula ningún promedio. Solo se ofrece lo que el rol puede usar y, en la
 * versión web, lo que la web tiene.
 */
export function PanelDeMateria({ subject, onClose, onEstudiantes, onEditar, onEliminar }: Props) {
  return (
    <Dialog open={subject !== null} onOpenChange={(abierto) => (abierto ? null : onClose())}>
      {subject ? (
        <DialogContent
          title={subject.name}
          // Guion que no parte línea: «2026-1» se cortaba en «2026-» / «1» en el teléfono.
          description={`${subject.code} · ${contar(subject.credits, 'crédito', 'créditos')} · Periodo ${subject.period.replace('-', '‑')}`}
          className="max-w-3xl"
        >
          <ContenidoDelPanel
            subject={subject}
            onClose={onClose}
            onEstudiantes={onEstudiantes}
            onEditar={onEditar}
            onEliminar={onEliminar}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function ContenidoDelPanel({
  subject,
  onClose,
  onEstudiantes,
  onEditar,
  onEliminar,
}: Omit<Props, 'subject'> & { subject: Subject }) {
  const navigate = useNavigate();
  const role = useUserRole();
  const grupos = useGroups();
  const consolidado = useConsolidated({ subjectId: subject._id, period: subject.period });

  const resumen = consolidado.data?.resumen ?? null;
  const gruposDeLaMateria = (grupos.data ?? []).filter((grupo) => grupo.subjectId === subject._id);

  const ir = (ruta: string, conMateria: boolean) => {
    onClose();
    if (!conMateria) {
      navigate(ruta);
      return;
    }
    const params = new URLSearchParams({ materia: subject._id, periodo: subject.period });
    navigate(`${ruta}?${params.toString()}`);
  };

  const disponible = (h: Herramienta) =>
    can(role, h.capacidad) && (!h.ruta || rutaEnWeb(h.ruta, esWeb, role));

  const clase: Herramienta[] = [
    {
      titulo: 'Pasar lista',
      detalle: 'Asistencia del día, a mano o con QR',
      Icono: CalendarCheck,
      ruta: '/asistencia',
      capacidad: 'attendance.read',
      conMateria: true,
    },
    {
      titulo: 'Notas',
      detalle: 'Planilla por cortes y componentes',
      Icono: GraduationCap,
      ruta: '/notas',
      capacidad: 'grades.read',
      conMateria: true,
    },
    {
      titulo: 'Estudiantes y grupos',
      detalle: 'Matricular, importar listado, crear grupos',
      Icono: Users,
      accion: () => {
        onClose();
        onEstudiantes(subject);
      },
      capacidad: 'subjects.write',
    },
  ];

  const seguimiento: Herramienta[] = [
    {
      titulo: 'Riesgo académico',
      detalle: 'Quién necesita intervención y por qué',
      Icono: ShieldAlert,
      ruta: '/riesgo',
      capacidad: 'analytics.risks',
    },
    {
      titulo: 'Actividades',
      detalle: 'Talleres, entregas y parciales con fecha',
      Icono: ClipboardList,
      ruta: '/actividades',
      capacidad: 'activities.read',
    },
    {
      titulo: 'Agenda',
      detalle: 'Horario de clases y eventos',
      Icono: CalendarDays,
      ruta: '/agenda',
      capacidad: 'subjects.read',
    },
  ];

  const puedeExportar = can(role, 'reports.export');
  const puedeEditar = can(role, 'subjects.write');
  const puedeEliminar = can(role, 'subjects.delete');

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {/* En el teléfono va a lo ancho: cinco cifras en dos columnas dejaban una coja. */}
        <Cifra
          etiqueta="Estudiantes"
          valor={resumen ? String(resumen.estudiantes) : '—'}
          className="col-span-2 sm:col-span-1"
        />
        <Cifra etiqueta="Grupos" valor={grupos.data ? String(gruposDeLaMateria.length) : '—'} />
        <Cifra
          etiqueta="Promedio"
          valor={resumen?.promedio != null ? resumen.promedio.toFixed(2) : '—'}
        />
        <Cifra etiqueta="Aprobados" valor={resumen ? String(resumen.aprobados) : '—'} />
        <Cifra
          etiqueta="Reprobados"
          valor={resumen ? String(resumen.reprobados) : '—'}
          alerta={(resumen?.reprobados ?? 0) > 0}
        />
      </dl>

      <Seccion titulo="Clase" herramientas={clase.filter(disponible)} ir={ir} />
      <Seccion titulo="Seguimiento" herramientas={seguimiento.filter(disponible)} ir={ir} />

      {puedeExportar ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-caption font-semibold text-muted">Exportar</h3>
          <div className="flex flex-wrap gap-2">
            <ExportButton
              kind="grades"
              etiqueta="Notas"
              period={subject.period}
              subjectId={subject._id}
              subjectCode={subject.code}
            />
            <ExportButton
              kind="attendance"
              etiqueta="Asistencia"
              period={subject.period}
              subjectId={subject._id}
              subjectCode={subject.code}
            />
          </div>
        </section>
      ) : null}

      {puedeEditar || puedeEliminar ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          {puedeEliminar ? (
            <Button
              variant="ghost"
              className="mr-auto text-danger hover:bg-danger-soft"
              onClick={() => {
                onClose();
                onEliminar(subject);
              }}
            >
              <Trash2 aria-hidden />
              Eliminar materia
            </Button>
          ) : null}
          {puedeEditar ? (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                onEditar(subject);
              }}
            >
              <Pencil aria-hidden />
              Editar materia
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Cifra({
  etiqueta,
  valor,
  alerta = false,
  className,
}: {
  etiqueta: string;
  valor: string;
  alerta?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1 rounded-lg border border-border bg-surface-alt px-3 py-2.5', className)}>
      <dt className="text-caption text-muted">{etiqueta}</dt>
      <dd className={cn('text-h3 font-semibold tabular-nums text-text', alerta && 'text-danger')}>{valor}</dd>
    </div>
  );
}

function Seccion({
  titulo,
  herramientas,
  ir,
}: {
  titulo: string;
  herramientas: Herramienta[];
  ir: (ruta: string, conMateria: boolean) => void;
}) {
  if (herramientas.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-caption font-semibold text-muted">{titulo}</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        {herramientas.map(({ titulo: nombre, detalle, Icono, ruta, accion, conMateria = false }) => (
          <button
            key={nombre}
            type="button"
            onClick={() => (accion ? accion() : ruta ? ir(ruta, conMateria) : undefined)}
            className={cn(
              'group flex items-start gap-3 rounded-lg border border-border bg-surface p-3 text-left',
              'transition-colors hover:border-primary hover:bg-primary-soft/40',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            )}
          >
            <Icono className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body font-semibold text-text">{nombre}</span>
              <span className="text-caption text-muted">{detalle}</span>
            </span>
            <ChevronRight
              className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </button>
        ))}
      </div>
    </section>
  );
}
