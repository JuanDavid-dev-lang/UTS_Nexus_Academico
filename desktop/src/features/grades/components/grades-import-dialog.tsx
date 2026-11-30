import { useMemo, useState } from 'react';
import { Dialog, DialogContent } from '@/shared/ui';
import { parseGrades } from '@/domain/grades/parse-grades';
import { useStudents } from '@/features/students/hooks/use-students';
import { useGroups, useSubjects } from '@/features/subjects/hooks/use-subjects';
import type { CutNumber } from '@/domain/schemas/academic';
import type { ColumnaDeNota, ComponenteNota } from '@/domain/schemas/grades';
import { toast } from '@/state/toast.store';
import { useImportarNotas, useLeerArchivoNotas } from '../hooks/use-grades-import';
import {
  ETIQUETA_ACADEMUSOFT,
  etiquetasPorDefecto,
  filasDesdeLectura,
  filasDesdeTexto,
  parseCell,
  resumirRevision,
  type FilaRevision,
} from '../lib/import-revision';
import { GradesImportEncabezado } from './grades-import-encabezado';
import { GradesImportEntrada } from './grades-import-entrada';
import { GradesImportRevision } from './grades-import-revision';

/**
 * Importación de calificaciones en dos pasos: entrada (pegar texto o subir
 * archivo) → revisión en tabla → escritura.
 *
 * La revisión no es ceremonia: una nota mal leída no da error, escribe una
 * calificación equivocada, y eso se descubre cuando el consolidado reprueba a
 * alguien que aprobó. Por eso confirmar exige mirar la tabla, y la respuesta
 * dice cuántas notas existentes se SOBRESCRIBIERON.
 *
 * El reporte «Ver Calificaciones» de Academusoft dice él mismo a qué corte y
 * componente va cada columna. Con él no se elige corte ni componente: la
 * cabecera de cada columna lo enseña y todas comparten una etiqueta.
 */

export function GradesImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // Piezas de estado que cambian a la vez al pasar de paso; se dejan como
  // `useState` porque cada una tiene un solo escritor y un reducer no ganaría
  // claridad.
  const [chosenGroup, setChosenGroup] = useState('');
  const [corte, setCorte] = useState<CutNumber>(1);
  const [componentType, setComponentType] = useState<ComponenteNota>('PARCIALES');
  const [text, setText] = useState('');
  const [labels, setLabels] = useState<string[]>([]);
  const [revision, setRevision] = useState<FilaRevision[] | null>(null);
  const [avisosScan, setAvisosScan] = useState<string[]>([]);
  /** Corte y componente de cada columna, si el archivo los trae. */
  const [columnasDetalle, setColumnasDetalle] = useState<ColumnaDeNota[] | null>(null);
  const [etiquetaComun, setEtiquetaComun] = useState(ETIQUETA_ACADEMUSOFT);

  const groupsQuery = useGroups();
  const subjectsQuery = useSubjects();
  const groups = groupsQuery.data ?? [];
  const groupId = chosenGroup || groups[0]?._id || '';

  const subjectName = useMemo(() => {
    const group = groups.find((candidate) => candidate._id === groupId);
    const subject = (subjectsQuery.data ?? []).find((candidate) => candidate._id === group?.subjectId);
    return subject ? `${subject.name} (${subject.code})` : '';
  }, [groups, groupId, subjectsQuery.data]);

  // Matriculados del grupo, para cruzar el texto pegado por cédula.
  const enrolledQuery = useStudents(groupId ? { groupId } : undefined);

  const parsed = useMemo(() => parseGrades(text), [text]);

  const confirmar = useImportarNotas(close);
  const leer = useLeerArchivoNotas((lectura) => {
    setLabels(etiquetasPorDefecto(lectura.columnas));
    setRevision(filasDesdeLectura(lectura));
    setAvisosScan(lectura.avisos);
    setColumnasDetalle(lectura.columnasDetalle);
  });

  function close() {
    setText('');
    setRevision(null);
    setLabels([]);
    setAvisosScan([]);
    setColumnasDetalle(null);
    setEtiquetaComun(ETIQUETA_ACADEMUSOFT);
    onOpenChange(false);
  }

  /** Paso texto → revisión: cruza por cédula exacta contra los matriculados. */
  function revisarTexto() {
    setLabels(etiquetasPorDefecto(parsed.columns));
    setRevision(filasDesdeTexto(parsed, enrolledQuery.data ?? []));
    setAvisosScan([]);
    setColumnasDetalle(null);
  }

  /** CSV se queda en el textarea; Excel, PDF y foto van al servidor a proponer. */
  async function handleFile(file: File | undefined) {
    if (!file) return;

    if (/\.(csv|txt|tsv)$/i.test(file.name)) {
      setText(await file.text());
      return;
    }
    if (!groupId) {
      toast.warning('Elige primero el grupo', 'Las notas se importan a un grupo concreto.');
      return;
    }
    leer.mutate({ groupId, archivo: file });
  }

  const resumen = resumirRevision(revision);

  function handleConfirm() {
    const filas = resumen.importables.map((fila) => ({
      studentId: fila.studentId as string,
      scores: fila.scores.map((cell) => {
        const value = parseCell(cell);
        return typeof value === 'number' ? value : null;
      }),
    }));
    if (columnasDetalle) {
      const label = etiquetaComun.trim() || ETIQUETA_ACADEMUSOFT;
      confirmar.mutate({ groupId, columnas: columnasDetalle.map((columna) => ({ ...columna, label })), filas });
      return;
    }
    confirmar.mutate({
      groupId,
      corte,
      componentType,
      labels: labels.map((label, i) => label.trim() || `Nota ${i + 1}`),
      filas,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(next) : close())}>
      <DialogContent
        title="Importar calificaciones"
        description="Pega las notas o sube un Excel, el PDF de Academusoft, otro PDF o una foto de la planilla. Nada se guarda hasta que revises."
        className="max-w-4xl"
      >
        <div className="flex flex-col gap-4">
          <GradesImportEncabezado
            grupos={groups}
            groupId={groupId}
            onGrupo={(id) => {
              setChosenGroup(id);
              setRevision(null);
            }}
            corte={corte}
            onCorte={setCorte}
            componentType={componentType}
            onComponente={setComponentType}
            conReporte={columnasDetalle !== null}
            etiquetaComun={etiquetaComun}
            onEtiquetaComun={setEtiquetaComun}
            subjectName={subjectName}
          />

          {revision === null ? (
            <GradesImportEntrada
              text={text}
              onText={setText}
              parsed={parsed}
              leyendo={leer.isPending}
              onArchivo={(archivo) => void handleFile(archivo)}
              puedeRevisar={parsed.rows.length > 0 && Boolean(groupId) && !enrolledQuery.isPending}
              onRevisar={revisarTexto}
              onCancelar={close}
            />
          ) : (
            <GradesImportRevision
              revision={revision}
              resumen={resumen}
              labels={labels}
              onLabel={(indice, valor) =>
                setLabels((previas) => previas.map((previa, j) => (j === indice ? valor : previa)))
              }
              onCelda={(clave, indice, valor) =>
                setRevision((previas) =>
                  (previas ?? []).map((previa) =>
                    previa.key === clave
                      ? { ...previa, scores: previa.scores.map((s, j) => (j === indice ? valor : s)) }
                      : previa,
                  ),
                )
              }
              columnasDetalle={columnasDetalle}
              avisosScan={avisosScan}
              corte={corte}
              confirmando={confirmar.isPending}
              onVolver={() => {
                setRevision(null);
                setColumnasDetalle(null);
              }}
              onConfirmar={handleConfirm}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
