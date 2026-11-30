import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarX,
  CheckCircle2,
  GraduationCap,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeaderRow,
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  RiskBadge,
  SkeletonStatGrid,
  StatCard,
} from '@/shared/ui';
import { useDashboard, useRisks } from '@/features/dashboard/hooks/use-dashboard';
import { contar, formatCount, formatGrade, formatPercent } from '@/shared/lib/format';
import { NextClassCard } from '@/features/agenda/components/next-class-card';
import { PorCalificarCard } from '@/features/dashboard/components/por-calificar-card';
import { usePeriodoSeleccionado } from '@/shared/hooks/use-periodo-actual';
import { useCurrentUser } from '@/state/session.store';

/**
 * Teacher dashboard.
 *
 * Answers three questions in order of urgency: how is the group doing, who
 * needs help right now, and what is the attendance situation. Everything else
 * belongs on its own page.
 */

const saludoFormatter = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/**
 * El panel abre diciendo qué hora del día es para quien lo mira.
 *
 * No es cortesía: es la pieza que confirma que la aplicación está viva y
 * mirando lo mismo que el docente. Un panel que dice «Hola, Juan» a las once de
 * la noche igual que a las siete de la mañana es un panel que no sabe nada.
 */
function saludoSegunHora(hora: number): string {
  if (hora < 12) return 'Buenos días';
  if (hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const user = useCurrentUser();
  const dashboard = useDashboard();
  const risks = useRisks();

  const summary = dashboard.data;
  const [periodo] = usePeriodoSeleccionado();

  const firstName = user?.fullName?.split(' ')[0] ?? 'Docente';
  const topRisks = risks.data?.slice(0, 6) ?? [];

  const hoy = useMemo(() => {
    const ahora = new Date();
    return { saludo: saludoSegunHora(ahora.getHours()), fecha: saludoFormatter.format(ahora) };
  }, []);

  const enRiesgo = summary?.riskStudents ?? 0;
  const cargando = dashboard.isFetching || risks.isFetching;

  return (
    <PageContainer>
      {/*
        Cabecera editorial, no un bloque verde con degradado: el saludo y la
        fecha son contexto, no un titular de campaña. El verde se queda para
        la acción.
      */}
      <PageHeader
        eyebrow={<span className="inline-block first-letter:uppercase">{hoy.fecha}</span>}
        title={`${hoy.saludo}, ${firstName}`}
        subtitle="Este es el estado actual de tus grupos."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void dashboard.refetch();
              void risks.refetch();
            }}
            loading={cargando}
          >
            <RefreshCw aria-hidden />
            Actualizar
          </Button>
        }
      />

      {/*
        Lo primero que ve el docente no es un número: es si hay algo que
        hacer. Un panel que solo informa obliga a interpretar seis cifras
        para llegar a la única conclusión que importa, y esa conclusión —hay
        gente que necesita intervención— cabe en una línea con un botón.
      */}
      {dashboard.isPending ? null : enRiesgo > 0 ? (
        <button
          type="button"
          onClick={() => navigate('/riesgo')}
          className="group flex w-full items-center gap-3 rounded-card border border-warning-border bg-warning-soft px-4 py-3 text-left transition-colors hover:border-warning"
        >
          <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold text-text">
              {formatCount(enRiesgo)}{' '}
              {enRiesgo === 1 ? 'estudiante necesita' : 'estudiantes necesitan'} seguimiento
            </span>
            <span className="block text-caption text-muted">
              Revisa el detalle y decide la intervención
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-caption font-semibold text-text">
            <span className="hidden @lg:inline">Ver riesgo</span>
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
          <span className="min-w-0">
            <span className="block text-body font-semibold text-text">Sin estudiantes en riesgo</span>
            <span className="block text-caption text-muted">
              Todo tu alumnado está dentro de los parámetros esperados
            </span>
          </span>
        </div>
      )}

      {dashboard.isPending ? (
        <SkeletonStatGrid />
      ) : dashboard.isError ? (
        <Card>
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-3 @6xl:grid-cols-6">
          <StatCard
            index={0}
            label="Promedio actual"
            value={formatGrade(summary?.averageGrade)}
            hint="Sobre cortes calificados"
            tone="quiet"
            icon={GraduationCap}
            // La escala es 0–5, así que el promedio como porcentaje de 5 es la
            // proporción real; sin ella un 3.2 y un 4.7 se ven igual de largos.
            {...(typeof summary?.averageGrade === 'number'
              ? { progress: (summary.averageGrade / 5) * 100 }
              : {})}
          />
          <StatCard
            index={1}
            label="Aprobados"
            value={formatCount(summary?.approvedStudents)}
            hint="Proyección al día de hoy"
            tone="quiet"
            icon={CheckCircle2}
          />
          <StatCard
            index={2}
            label="Reprobados"
            value={formatCount(summary?.failedStudents)}
            hint="Al menos una materia perdida"
            // Color solo cuando hay algo que atender: un «0» en rojo es una
            // alarma que no existe.
            tone={(summary?.failedStudents ?? 0) > 0 ? 'danger' : 'quiet'}
            icon={XCircle}
          />
          <StatCard
            index={3}
            label="En riesgo"
            value={formatCount(summary?.riskStudents)}
            hint="Requieren seguimiento"
            tone={enRiesgo > 0 ? 'warning' : 'quiet'}
            icon={AlertTriangle}
            onClick={() => navigate('/riesgo')}
          />
          <StatCard
            index={4}
            label="Asistencia"
            value={formatPercent(summary?.averageAttendance)}
            hint="Ponderada por minutos"
            tone="quiet"
            icon={CalendarX}
            {...(typeof summary?.averageAttendance === 'number'
              ? { progress: summary.averageAttendance }
              : {})}
          />
          <StatCard
            index={5}
            label="Estudiantes"
            value={formatCount(summary?.totalStudents)}
            hint={`${contar(summary?.totalSubjects, 'materia')} a tu cargo`}
            tone="quiet"
            icon={Users}
            onClick={() => navigate('/estudiantes')}
          />
        </div>
      )}

      {/*
        Tu jornada: la próxima clase y lo que falta por calificar. Aquí había
        dos gráficas —barras de aprobados/reprobados/en riesgo y un anillo de
        asistencia— que repetían las cifras de las tarjetas de arriba. Esto
        responde lo que el docente viene a preguntar al abrir la aplicación.
      */}
      <section aria-label="Tu jornada" className="grid items-start gap-4 @5xl:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="text-body font-semibold text-text">Tu jornada</h2>
          <NextClassCard compacto />
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-body font-semibold text-text">Pendientes</h2>
          <PorCalificarCard period={periodo} />
        </div>
      </section>

      <Card>
        <CardHeaderRow
          title="Estudiantes que necesitan atención"
          description="Ordenados por nivel de riesgo"
          actions={
            <Button variant="ghost" size="sm" onClick={() => navigate('/riesgo')}>
              Ver todos
              <ArrowRight aria-hidden />
            </Button>
          }
        />
        <CardContent>
          {risks.isPending ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="skeleton h-14 rounded-lg" />
              ))}
            </div>
          ) : risks.isError ? (
            <ErrorState error={risks.error} onRetry={() => void risks.refetch()} />
          ) : topRisks.length === 0 ? (
            <EmptyState
              title="Ningún estudiante en riesgo"
              message="Todos tus estudiantes están dentro de los parámetros esperados."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {topRisks.map((risk) => (
                <li key={`${risk.studentId}-${risk.subjectId}`}>
                  {/*
                    La fila entera lleva a riesgo, no solo un enlace al final.
                    Es un botón y no un `div` con `onClick` para que el teclado
                    llegue a ella y el lector de pantalla la anuncie como lo que
                    es: la forma de abrir el expediente de ese estudiante.
                  */}
                  <button
                    type="button"
                    onClick={() => navigate('/riesgo')}
                    className="flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left transition-colors duration-200 hover:border-border-strong hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    <Avatar name={risk.fullName} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-body font-medium text-text">
                        {risk.fullName}
                      </span>
                      <span className="truncate text-caption tabular text-muted">
                        Cédula {risk.code} · Nota {formatGrade(risk.notaFinal)} · Asistencia{' '}
                        {formatPercent(risk.attendanceRate)}
                      </span>
                    </div>
                    <RiskBadge
                      level={risk.level}
                      {...(risk.motivos[0] ? { reason: risk.motivos[0] } : {})}
                      className="max-w-md"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
