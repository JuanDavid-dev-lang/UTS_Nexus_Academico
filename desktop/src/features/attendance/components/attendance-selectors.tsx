import { Field, Input, NativeSelect } from '@/shared/ui';
import { opcionesDePeriodo, toIsoDate } from '@/shared/lib/format';

interface OpcionMateria {
  _id: string;
  name: string;
  code: string;
}

interface OpcionGrupo {
  _id: string;
  name: string;
}

interface AttendanceSelectorsProps {
  period: string;
  onPeriod: (valor: string) => void;
  subjectId: string;
  onSubject: (valor: string) => void;
  materias: OpcionMateria[];
  /** Grupos de la materia elegida; vacío si aún no hay materia. */
  grupos: OpcionGrupo[];
  grupoElegido: string;
  onGroup: (valor: string) => void;
  date: string;
  onDate: (valor: string) => void;
}

/** Periodo, materia, grupo y fecha de la clase. */
export function AttendanceSelectors({
  period,
  onPeriod,
  subjectId,
  onSubject,
  materias: periodSubjects,
  grupos: gruposDeMateria,
  grupoElegido,
  onGroup,
  date,
  onDate,
}: AttendanceSelectorsProps) {
  return (
    <div className="surface-well flex flex-wrap items-end gap-3 p-3">
      <Field label="Periodo" className="w-36">
        {(props) => (
          <NativeSelect
            {...props}
            value={period}
            onChange={(event) => onPeriod(event.target.value)}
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
            onChange={(event) => onSubject(event.target.value)}
            disabled={periodSubjects.length === 0}
          >
            <option value="">Selecciona una materia</option>
            {periodSubjects.map((subject) => (
              <option key={subject._id} value={subject._id}>
                {subject.name} ({subject.code})
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>

      {gruposDeMateria.length > 0 ? (
        <Field label="Grupo" className="w-36">
          {(props) => (
            <NativeSelect
              {...props}
              value={grupoElegido}
              onChange={(event) => onGroup(event.target.value)}
              disabled={gruposDeMateria.length === 1}
            >
              {gruposDeMateria.length > 1 ? <option value="">Elige el grupo</option> : null}
              {gruposDeMateria.map((group) => (
                <option key={group._id} value={group._id}>
                  {group.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      ) : null}

      <Field label="Fecha de clase" className="w-48">
        {(props) => (
          <Input
            {...props}
            type="date"
            value={date}
            max={toIsoDate()}
            onChange={(event) => onDate(event.target.value)}
          />
        )}
      </Field>
    </div>
  );
}
