import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarRange,
  CheckCircle2,
  FileUp,
  LayoutTemplate,
  ListChecks,
  Plus,
  Sigma,
  XCircle,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  NativeSelect,
  PageContainer,
  PageHeader,
  SkeletonTable,
  StatCard,
} from '@/shared/ui';
import {
  useConsolidated,
  useEnrolledStudents,
} from '@/features/grades/hooks/use-grades';
import { GradesImportDialog } from '@/features/grades/components/grades-import-dialog';
import { GradeTemplatesDialog } from '@/features/grades/components/grade-templates-dialog';
import { useCurrentStructure } from '@/features/grades/hooks/use-grade-templates';
import { PendingGradesCard } from '@/features/grades/components/pending-grades-card';
import { StudentBreakdownDialog } from '@/features/grades/components/student-breakdown-dialog';
import { PlanillaNotas, type VistaPlanilla } from '@/features/grades/components/planilla-notas';
import { useGroups, useSubjects } from '@/features/subjects/hooks/use-subjects';
import { useCurrentUser, useUserRole } from '@/state/session.store';
import { useEnLinea } from '@/state/connectivity.store';
import { TEXTO_SIN_CONEXION } from '@/features/offline/requiere-conexion';
import { ExportButton } from '@/features/reports/components/export-button';
import { useRecorteWeb } from '@/shared/hooks/use-recorte-web';
import { can } from '@/core/auth/permissions';
import { etiquetaDeGrupo, formatGrade, opcionesDePeriodo, contar } from '@/shared/lib/format';
import { usePeriodoSeleccionado } from '@/shared/hooks/use-periodo-actual';
import { filasDePlanilla } from '@/domain/grades/planilla';

/**
 * Grade capture and consolidated view.
 *
 * The final mark is NEVER computed here. The client posts individual component
 * scores and reads back what the backend's canonical engine produced - two
 * implementations of the same rubric would eventually disagree, and the one
 * students see has to be the authoritative one.
 */

export default function GradesPage() {
  // El menú de una materia (Materias) llega con ?materia=&periodo= ya elegidos.
  const [parametros] = useSearchParams();
  const [period, setPeriod] = usePeriodoSeleccionado(parametros.get('periodo'));
  const [subjectId, setSubjectId] = useState(() => parametros.get('materia') ?? '');
  const [importOpen, setImportOpen] = useState(false);
  const enLinea = useEnLinea();
  const [plantillasOpen, setPlantillasOpen] = useState(false);
  // Se guarda el ID y no la fila: la fila es una foto, y el desglose ahora
  // también registra notas — con la foto, cada nota añadida no se vería hasta
  // cerrar y volver a abrir. Con el ID, la fila se re-deriva del consolidado
  // fresco en cada render.
  const [desgloseId, setDesgloseId] = useState<string | null>(null);
  const [vistaPlanilla, setVistaPlanilla] = useState<VistaPlanilla>('completa');

  const user = useCurrentUser();
  const role = useUserRole();
  const canWrite = can(role, 'grades.write');
  const puedeExportar = can(role, 'reports.export');
  // Importar lee Excel, PDF o fotos en el servidor: en la versión web no está.
  const recorteWeb = useRecorteWeb();

  const subjects = useSubjects();
  const groups = useGroups();
  // Cada grupo de la materia (A194, A193…) es un salón distinto: el
  // consolidado se puede ver de uno solo o de todos juntos.
  const [groupId, setGroupId] = useState('');
  const gruposDeMateria = useMemo(
    () =>
      (groups.data ?? [])
        .filter((group) => group.subjectId === subjectId && (!group.period || group.period === period))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    [groups.data, subjectId, period],
  );
  const grupoElegido = gruposDeMateria.some((group) => group._id === groupId) ? groupId : '';
  const consolidated = useConsolidated(
    { period, subjectId: subjectId || undefined, groupId: grupoElegido || undefined },
    true,
  );
  const enrolled = useEnrolledStudents({ subjectId, period, groupId: grupoElegido || undefined });
  // La plantilla aplicada a esta materia y grupo: el desglose propone con ella
  // lo que falta, y el servidor pone el peso al guardar.
  const estructura = useCurrentStructure({ period, subjectId: subjectId || undefined, groupId: grupoElegido || undefined });

  // Default to the first subject of the selected period so the page is useful
  // immediately instead of showing an empty selector.
  useEffect(() => {
    if (subjectId) return;
    const first = subjects.data?.find((subject) => subject.period === period);
    if (first) setSubjectId(first._id);
  }, [subjects.data, period, subjectId]);

  const periodSubjects = useMemo(
    () => (subjects.data ?? []).filter((subject) => subject.period === period),
    [subjects.data, period],
  );

  const rows = useMemo(() => consolidated.data?.items ?? [], [consolidated.data]);
  const materiaActiva = periodSubjects.find((subject) => subject._id === subjectId);

  // La fila viva del estudiante abierto (null si aún no tiene notas) y su
  // identidad, que para un estudiante sin notas sale de la matrícula.
  const desgloseRow = rows.find((row) => row.studentId === desgloseId) ?? null;
  const desgloseStudent = desgloseId
    ? desgloseRow ??
      (() => {
        const enrolledStudent = enrolled.data.find((student) => student._id === desgloseId);
        return enrolledStudent
          ? { studentId: enrolledStudent._id, code: enrolledStudent.code, fullName: enrolledStudent.fullName }
          : null;
      })()
    : null;

  // Las cifras de cabecera las calcula el servidor (`resumen` del
  // consolidado); aquí solo se pintan.
  const resumen = consolidated.data?.resumen ?? null;

  // La planilla lleva a todo el grupo: con una materia elegida se suman los
  // matriculados que aún no tienen notas. Sin materia, la matrícula no acota.
  const filas = useMemo(
    () => filasDePlanilla(rows, subjectId ? enrolled.data : []),
    [rows, subjectId, enrolled.data],
  );
  const grupoActivo = gruposDeMateria.find((group) => group._id === grupoElegido);
  const ficha = {
    titulo: materiaActiva ? `${materiaActiva.name} (${materiaActiva.code})` : 'Todas las materias',
    detalles: [
      ...(grupoActivo
        ? [etiquetaDeGrupo(grupoActivo.name)]
        : gruposDeMateria.length > 1
          ? ['Todos los grupos']
          : []),
      `Periodo ${period}`,
      `${filas.length} estudiante${filas.length === 1 ? '' : 's'}`,
    ],
  };

  return (
    <PageContainer>
      <PageHeader
        // Periodo y materia son el contexto de todo lo que hay debajo: sin
        // ellos a la vista, una tabla de doce filas puede ser el grupo entero o
        // un resto de otro semestre y no hay forma de saberlo sin bajar a los
        // desplegables.
        eyebrow={
          <>
            <CalendarRange className="size-3.5" aria-hidden />
            {period}
            {materiaActiva ? ` · ${materiaActiva.name}` : ' · Todas las materias'}
          </>
        }
        title="Notas"
        subtitle="Captura por componente; el consolidado lo calcula el motor académico"
        actions={
          canWrite || puedeExportar ? (
            <>
              {puedeExportar ? (
                <ExportButton
                  kind="grades"
                  period={period}
                  subjectId={subjectId || undefined}
                  groupId={grupoElegido || undefined}
                  subjectCode={materiaActiva?.code}
                />
              ) : null}
              {canWrite ? (
                <Button variant="secondary" onClick={() => setPlantillasOpen(true)}>
                  <LayoutTemplate aria-hidden />
                  Plantillas
                </Button>
              ) : null}
              {canWrite && !recorteWeb ? (
                <Button
                  variant="secondary"
                  onClick={() => setImportOpen(true)}
                  disabled={!enLinea}
                  title={enLinea ? undefined : TEXTO_SIN_CONEXION}
                >
                  <FileUp aria-hidden />
                  Importar notas
                </Button>
              ) : null}
              {canWrite ? (
                <Button
                  variant="primary"
                  // Abre el menú completo del primer matriculado: el desglose es
                  // ahora donde se registra, con cada componente y sus subnotas
                  // a la vista y un selector para cambiar de estudiante.
                  onClick={() => setDesgloseId(enrolled.data[0]?._id ?? null)}
                  disabled={!subjectId || enrolled.data.length === 0}
                >
                  <Plus aria-hidden />
                  Registrar nota
                </Button>
              ) : null}
            </>
          ) : null
        }
      />

      {/*
        El fallo de la matrícula tiene que verse: antes solo apagaba el botón
        de registrar y el docente reportaba «dejó de funcionar» sin más pista.
      */}
      {enrolled.isError ? (
        <Card>
          <ErrorState error={enrolled.error} onRetry={enrolled.refetch} />
        </Card>
      ) : null}

      {canWrite && <GradesImportDialog open={importOpen} onOpenChange={setImportOpen} />}
      {canWrite && (
        <GradeTemplatesDialog
          open={plantillasOpen}
          onOpenChange={setPlantillasOpen}
          period={period}
          subjects={periodSubjects}
          groups={(groups.data ?? []).filter((group) => !group.period || group.period === period)}
          {...(subjectId ? { subjectId } : {})}
          {...(grupoElegido ? { groupId: grupoElegido } : {})}
        />
      )}

      {/* Los filtros van en un pozo: son lo que acota la tabla de abajo, y
          sueltos sobre el fondo parecían dos campos de un formulario. */}
      <div className="surface-well flex flex-wrap items-end gap-3 p-3">
        <Field label="Periodo" className="w-40">
          {(props) => (
            <NativeSelect
              {...props}
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value);
                setSubjectId('');
              }}
            >
              {opcionesDePeriodo(period).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>

        <Field label="Materia" className="min-w-64 flex-1 max-w-sm">
          {(props) => (
            <NativeSelect
              {...props}
              value={subjectId}
              onChange={(event) => {
                setSubjectId(event.target.value);
                setGroupId('');
              }}
              disabled={periodSubjects.length === 0}
            >
              <option value="">Todas las materias</option>
              {periodSubjects.map((subject) => (
                <option key={subject._id} value={subject._id}>
                  {subject.name} ({subject.code})
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>

        {gruposDeMateria.length > 1 ? (
          <Field label="Grupo" className="w-40">
            {(props) => (
              <NativeSelect {...props} value={grupoElegido} onChange={(event) => setGroupId(event.target.value)}>
                <option value="">Todos los grupos</option>
                {gruposDeMateria.map((group) => (
                  <option key={group._id} value={group._id}>
                    {group.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        ) : null}

        {/* Qué plantilla rige lo que se va a registrar. Sin ella no se dice
            nada: «sin plantilla» sonaría a que falta algo. */}
        {estructura.data ? (
          <span className="ml-auto inline-flex items-center gap-1.5 self-center text-caption text-muted">
            <LayoutTemplate className="size-3.5 text-primary" aria-hidden />
            Plantilla: <strong className="font-semibold text-text">{estructura.data.nombre || 'aplicada'}</strong>
            {estructura.data.groupId ? ' (del grupo)' : ' (toda la materia)'}
          </span>
        ) : null}
      </div>

      {/*
        Las cuatro métricas usan el mismo componente que el panel.
        Antes eran cuatro `Card` montadas a mano con `CardTitle` forzado a
        `text-h3` y una `Progress` dentro: la misma información que el panel
        muestra con `StatCard`, pintada de otra manera. Dos formas de dibujar
        «una cifra con su contexto» en la misma aplicación es exactamente el
        problema que el sistema de diseño existe para no tener.
      */}
      {resumen && resumen.estudiantes > 0 ? (
        <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
          <StatCard
            index={0}
            label="Promedio del grupo"
            value={resumen.promedio === null ? '—' : formatGrade(resumen.promedio)}
            hint={`Sobre 5.0 · ${resumen.conNotas} con notas`}
            // Sin semáforo: decidir aquí si un promedio «aprueba» sería repetir
            // la regla del 3.0 en el cliente. Lo que tiene color es el conteo de
            // reprobados, que ya viene decidido del servidor.
            tone="quiet"
            icon={Sigma}
            progress={((resumen.promedio ?? 0) / 5) * 100}
          />
          <StatCard
            index={1}
            label="Aprobando"
            value={resumen.aprobados}
            hint={`de ${contar(resumen.estudiantes, 'estudiante')}`}
            tone="quiet"
            icon={CheckCircle2}
            progress={(resumen.aprobados / resumen.estudiantes) * 100}
          />
          <StatCard
            index={2}
            label="Reprobando"
            value={resumen.reprobados}
            hint={`de ${contar(resumen.estudiantes, 'estudiante')}`}
            tone={resumen.reprobados > 0 ? 'danger' : 'quiet'}
            icon={XCircle}
            progress={(resumen.reprobados / resumen.estudiantes) * 100}
          />
          <StatCard
            index={3}
            label="Cortes completos"
            value={`${resumen.completos} / ${resumen.estudiantes}`}
            hint="Con los 3 cortes calificados"
            tone="quiet"
            icon={ListChecks}
            progress={(resumen.completos / resumen.estudiantes) * 100}
          />
        </div>
      ) : null}

      {/* Antes de la tabla: en la semana de cierre, "qué me falta" pesa más que
          "cuánto sacó cada uno". */}
      <PendingGradesCard period={period} subjectId={subjectId || undefined} />

      {consolidated.isPending ? (
        <SkeletonTable rows={8} columns={6} />
      ) : consolidated.isError ? (
        <Card>
          <ErrorState error={consolidated.error} onRetry={() => void consolidated.refetch()} />
        </Card>
      ) : filas.length === 0 ? (
        <Card>
          <EmptyState
            title="Sin notas en este periodo"
            message="Cuando registres la primera nota, la planilla aparecerá aquí calculada con la rúbrica 30/60/10."
          />
        </Card>
      ) : (
        <PlanillaNotas
          filas={filas}
          consolidado={rows}
          vista={vistaPlanilla}
          onVistaChange={setVistaPlanilla}
          onAbrir={setDesgloseId}
          ficha={ficha}
        />
      )}

      {/* La fila del consolidado dice cuánto sacó; esto, de qué notas salió —
          y es donde se registran las nuevas, componente por componente. */}
      <StudentBreakdownDialog
        open={desgloseId !== null}
        onOpenChange={(next) => !next && setDesgloseId(null)}
        student={desgloseStudent}
        row={desgloseRow}
        {...(canWrite && enrolled.data.length > 0
          ? { students: enrolled.data, onSelectStudent: setDesgloseId }
          : {})}
        canWrite={canWrite}
        estructura={estructura.data ?? null}
        {...(canWrite && subjectId && user
          ? { capture: { subjectId, teacherId: user.id, period } }
          : {})}
      />
    </PageContainer>
  );
}
