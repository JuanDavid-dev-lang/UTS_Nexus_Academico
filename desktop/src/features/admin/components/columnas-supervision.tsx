import { Eye } from 'lucide-react';
import { Avatar, Badge, Button, type Column } from '@/shared/ui';
import type { UsuarioPersonal } from '@/domain/schemas/users';
import type { ProfesorAdmin } from '@/domain/schemas/academic';

/** Columnas de la tabla de docentes. `onPreview` abre su ficha. */
export function columnasProfesores(onPreview: (row: ProfesorAdmin) => void): Column<ProfesorAdmin>[] {
  return [
    {
      key: 'docente',
      header: 'Docente / Cuenta',
      width: '2.5fr',
      sortValue: (row) => `${row.apellidos} ${row.nombres}`,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={`${row.nombres} ${row.apellidos}`} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-text">{row.apellidos}, {row.nombres}</span>
            <span className="truncate text-caption text-muted">
              {row.userId?.email ?? 'Sin correo vinculado'}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'cedula',
      header: 'Cédula / Documento',
      width: '1.2fr',
      cell: (row) => <span className="text-caption tabular">{row.cedula || 'Sin cédula'}</span>,
    },
    {
      key: 'estado',
      header: 'Estado',
      width: '1fr',
      align: 'center',
      cell: (row) => (
        <Badge tone={row.estado === 'APROBADO' ? 'success' : row.estado === 'PENDIENTE' ? 'warning' : 'danger'}>
          {row.estado}
        </Badge>
      ),
    },
    {
      key: 'programas',
      header: 'Programas',
      width: '1.5fr',
      cell: (row) => (
        <span className="truncate text-caption text-muted" title={row.programas.join(', ')}>
          {row.programas.length > 0 ? row.programas.join(', ') : 'Institucional'}
        </span>
      ),
    },
    {
      key: 'director',
      header: 'Director de grado',
      width: '1fr',
      align: 'center',
      cell: (row) => (
        <Badge tone={row.esDirectorTrabajoGrado ? 'primary' : 'neutral'}>
          {row.esDirectorTrabajoGrado ? 'Sí' : 'No'}
        </Badge>
      ),
    },
    {
      key: 'acciones',
      header: 'Previsualizar',
      width: '1fr',
      align: 'center',
      cell: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPreview(row)}
          className="gap-1.5"
        >
          <Eye className="size-3.5" aria-hidden />
          Ver ficha
        </Button>
      ),
    },
  ];
}

/** Columnas de la tabla de cuentas. `onPreview` abre su ficha. */
export function columnasCuentas(onPreview: (row: UsuarioPersonal) => void): Column<UsuarioPersonal>[] {
  return [
    {
      key: 'usuario',
      header: 'Usuario',
      width: '2.5fr',
      sortValue: (row) => row.fullName,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.fullName} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-text">{row.fullName}</span>
            <span className="truncate text-caption text-muted">{row.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Rol en Sistema',
      width: '1.5fr',
      align: 'center',
      cell: (row) => {
        const tone =
          row.role === 'ADMIN'
            ? 'danger'
            : row.role === 'COORDINATOR'
              ? 'primary'
              : row.role === 'PROFESSOR'
                ? 'success'
                : 'neutral';
        return (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <Badge tone={tone}>{row.role}</Badge>
            {row.role !== 'ADMIN' && row.institucion && (
              <Badge tone="neutral" title={row.institucion.nombre}>
                {row.institucion.sigla}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'programas',
      header: 'Alcance / Programas',
      width: '2fr',
      cell: (row) => (
        <span className="truncate text-caption text-muted" title={row.programas.join(', ')}>
          {row.programas.length > 0 ? row.programas.join(', ') : 'Alcance total o sin programa'}
        </span>
      ),
    },
    {
      key: 'acciones',
      header: 'Detalles',
      width: '1fr',
      align: 'center',
      cell: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPreview(row)}
          className="gap-1.5"
        >
          <Eye className="size-3.5" aria-hidden />
          Ver cuenta
        </Button>
      ),
    },
  ];
}
