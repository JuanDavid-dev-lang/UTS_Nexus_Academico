import { Badge, Tooltip, type Column } from '@/shared/ui';
import type {
  DocenteCoordinacion,
  GrupoCoordinacion,
  MateriaCoordinacion,
} from '@/domain/schemas/coordination';
import { ChipRiesgo } from './chip-riesgo';
import { nota, porcentaje } from './formato-coordinacion';

export const columnasMateria: Column<MateriaCoordinacion>[] = [
  {
    key: 'materia',
    header: 'Materia',
    width: 'minmax(220px, 2fr)',
    sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-0">
        <p className="truncate text-body font-medium text-text">{row.name}</p>
        <p className="truncate text-caption text-muted">
          {row.code} · {row.period}
        </p>
      </div>
    ),
  },
  {
    key: 'programa',
    header: 'Programa',
    width: 'minmax(170px, 1.4fr)',
    sortValue: (row) => row.programaNombre,
    cell: (row) => (
      <div className="flex min-w-0 items-center gap-1">
        <span className="truncate text-body text-text">{row.programaNombre}</span>
        {row.programaDeducido && (
          // El dato aproximado se marca. Sin la marca se lee como declarado,
          // y un programa deducido de la adscripción del docente puede estar
          // mal: es una pista, no un hecho.
          <Tooltip content="Deducido de la adscripción del docente: la materia no tiene programa asignado">
            <span className="text-caption text-warning">*</span>
          </Tooltip>
        )}
      </div>
    ),
  },
  {
    key: 'docente',
    header: 'Docente',
    width: 'minmax(180px, 1.4fr)',
    sortValue: (row) => row.docente?.nombre ?? '',
    cell: (row) =>
      row.docente ? (
        <div className="min-w-0">
          <p className="truncate text-body text-text">{row.docente.nombre}</p>
          <p className="truncate text-caption text-muted">{row.docente.email}</p>
        </div>
      ) : (
        <Badge tone="warning">Sin asignar</Badge>
      ),
  },
  {
    key: 'grupos',
    header: 'Grupos',
    align: 'right',
    width: '90px',
    sortValue: (row) => row.grupos,
    cell: (row) => <span className="tabular-nums text-body text-text">{row.grupos}</span>,
  },
  {
    key: 'estudiantes',
    header: 'Estudiantes',
    align: 'right',
    width: '110px',
    sortValue: (row) => row.estudiantes,
    cell: (row) => <span className="tabular-nums text-body text-text">{row.estudiantes}</span>,
  },
  {
    key: 'promedio',
    header: 'Promedio',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.promedio ?? -1,
    cell: (row) => (
      <span
        className={
          row.promedio != null && row.promedio < 3
            ? 'tabular-nums text-body font-semibold text-danger'
            : 'tabular-nums text-body text-text'
        }
      >
        {nota(row.promedio)}
      </span>
    ),
  },
  {
    key: 'asistencia',
    header: 'Asistencia',
    align: 'right',
    width: '105px',
    sortValue: (row) => row.asistencia ?? -1,
    cell: (row) => (
      <span className="tabular-nums text-body text-muted">{porcentaje(row.asistencia)}</span>
    ),
  },
  {
    key: 'riesgo',
    header: 'En riesgo',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.enRiesgo,
    cell: (row) => <ChipRiesgo cantidad={row.enRiesgo} />,
  },
];

export const columnasDocente: Column<DocenteCoordinacion>[] = [
  {
    key: 'docente',
    header: 'Docente',
    width: 'minmax(200px, 1.6fr)',
    sortValue: (row) => row.nombre,
    cell: (row) => (
      <div className="min-w-0">
        <p className="truncate text-body font-medium text-text">{row.nombre}</p>
        <p className="truncate text-caption text-muted">
          {[row.cedula, row.email].filter(Boolean).join(' · ')}
        </p>
      </div>
    ),
  },
  {
    key: 'materias',
    header: 'Materias que dicta',
    width: 'minmax(240px, 2fr)',
    sortValue: (row) => row.materias.length,
    cell: (row) => (
      <div className="flex min-w-0 flex-wrap gap-1">
        {row.materias.slice(0, 3).map((materia) => (
          <Badge key={materia.id} tone="neutral">
            {materia.code}
          </Badge>
        ))}
        {row.materias.length > 3 && (
          <Tooltip content={row.materias.map((materia) => materia.name).join(' · ')}>
            <Badge tone="neutral">+{row.materias.length - 3}</Badge>
          </Tooltip>
        )}
      </div>
    ),
  },
  {
    key: 'programas',
    header: 'Adscripción',
    width: 'minmax(160px, 1.2fr)',
    cell: (row) =>
      row.programasNombres.length > 0 ? (
        <span className="truncate text-caption text-muted">
          {row.programasNombres.join(' · ')}
        </span>
      ) : (
        <span className="text-caption text-muted">—</span>
      ),
  },
  {
    key: 'grupos',
    header: 'Grupos',
    align: 'right',
    width: '90px',
    sortValue: (row) => row.grupos,
    cell: (row) => <span className="tabular-nums text-body text-text">{row.grupos}</span>,
  },
  {
    key: 'estudiantes',
    header: 'Estudiantes',
    align: 'right',
    width: '110px',
    sortValue: (row) => row.estudiantes,
    cell: (row) => <span className="tabular-nums text-body text-text">{row.estudiantes}</span>,
  },
  {
    key: 'promedio',
    header: 'Promedio',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.promedio ?? -1,
    cell: (row) => <span className="tabular-nums text-body text-text">{nota(row.promedio)}</span>,
  },
  {
    key: 'riesgo',
    header: 'En riesgo',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.enRiesgo,
    cell: (row) => <ChipRiesgo cantidad={row.enRiesgo} />,
  },
];

export const columnasGrupo: Column<GrupoCoordinacion>[] = [
  {
    key: 'grupo',
    header: 'Grupo',
    width: 'minmax(120px, 1fr)',
    sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-0">
        <p className="truncate text-body font-medium text-text">{row.name}</p>
        <p className="truncate text-caption text-muted">{row.period}</p>
      </div>
    ),
  },
  {
    key: 'materia',
    header: 'Materia',
    width: 'minmax(220px, 2fr)',
    sortValue: (row) => row.materia?.name ?? '',
    cell: (row) => (
      <div className="min-w-0">
        <p className="truncate text-body text-text">{row.materia?.name ?? '—'}</p>
        <p className="truncate text-caption text-muted">{row.programaNombre}</p>
      </div>
    ),
  },
  {
    key: 'docente',
    header: 'Docente',
    width: 'minmax(180px, 1.4fr)',
    sortValue: (row) => row.docente?.nombre ?? '',
    cell: (row) =>
      row.docente ? (
        <span className="truncate text-body text-text">{row.docente.nombre}</span>
      ) : (
        <Badge tone="warning">Sin asignar</Badge>
      ),
  },
  {
    key: 'estudiantes',
    header: 'Estudiantes',
    align: 'right',
    width: '110px',
    sortValue: (row) => row.estudiantes,
    cell: (row) => <span className="tabular-nums text-body text-text">{row.estudiantes}</span>,
  },
  {
    key: 'promedio',
    header: 'Promedio',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.promedio ?? -1,
    cell: (row) => <span className="tabular-nums text-body text-text">{nota(row.promedio)}</span>,
  },
  {
    key: 'riesgo',
    header: 'En riesgo',
    align: 'right',
    width: '100px',
    sortValue: (row) => row.enRiesgo,
    cell: (row) => <ChipRiesgo cantidad={row.enRiesgo} />,
  },
];
