import { Field, Input, NativeSelect } from '@/shared/ui';
import type { CutNumber } from '@/domain/schemas/academic';
import type { ComponenteNota } from '@/domain/schemas/grades';

interface GradesImportEncabezadoProps {
  grupos: { _id: string; name: string; period?: string | null }[];
  groupId: string;
  onGrupo: (id: string) => void;
  corte: CutNumber;
  onCorte: (corte: CutNumber) => void;
  componentType: ComponenteNota;
  onComponente: (componente: ComponenteNota) => void;
  /** `true` cuando el archivo trae corte y componente por columna (Academusoft). */
  conReporte: boolean;
  etiquetaComun: string;
  onEtiquetaComun: (valor: string) => void;
  subjectName: string;
}

/** Grupo, corte, componente (o etiqueta común) y materia del grupo. */
export function GradesImportEncabezado({
  grupos: groups,
  groupId,
  onGrupo,
  corte,
  onCorte,
  componentType,
  onComponente,
  conReporte: columnasDetalle,
  etiquetaComun,
  onEtiquetaComun,
  subjectName,
}: GradesImportEncabezadoProps) {
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Grupo" className="min-w-56 flex-1">
          {(props) => (
            <NativeSelect {...props} value={groupId} onChange={(event) => onGrupo(event.target.value)}>
              {groups.map((group) => (
                <option key={group._id} value={group._id}>
                  {group.name}
                  {group.period ? ` · ${group.period}` : ''}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        {/* Con el reporte de Academusoft cada columna ya dice su corte y su
            componente: elegirlos aquí no significaría nada. */}
        {!columnasDetalle && (
          <>
            <Field label="Corte" className="w-28">
              {(props) => (
                <NativeSelect {...props} value={corte} onChange={(event) => onCorte(Number(event.target.value) as CutNumber)}>
                  <option value={1}>Corte 1</option>
                  <option value={2}>Corte 2</option>
                  <option value={3}>Corte 3</option>
                </NativeSelect>
              )}
            </Field>
            <Field label="Componente" className="w-44">
              {(props) => (
                <NativeSelect {...props} value={componentType} onChange={(event) => onComponente(event.target.value as ComponenteNota)}>
                  <option value="TRABAJOS">Trabajos (30%)</option>
                  <option value="PARCIALES">Parciales (60%)</option>
                  <option value="AUTOEVALUACION">Autoevaluación (10%)</option>
                </NativeSelect>
              )}
            </Field>
          </>
        )}
        {columnasDetalle && (
          <Field
            label="Etiqueta de las notas"
            className="w-48"
            hint="Con la misma etiqueta, volver a importar el reporte actualiza estas notas."
          >
            {(props) => (
              <Input {...props} value={etiquetaComun} onChange={(event) => onEtiquetaComun(event.target.value)} />
            )}
          </Field>
        )}
      </div>
      {subjectName ? (
        <p className="-mt-2 text-caption text-muted">Materia del grupo: {subjectName}</p>
      ) : null}
    </>
  );
}
