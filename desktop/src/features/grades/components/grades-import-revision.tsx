import { Upload } from 'lucide-react';
import { Badge, Button, DialogFooter, Input } from '@/shared/ui';
import type { ColumnaDeNota } from '@/domain/schemas/grades';
import {
  NIVEL_BADGE,
  NOMBRE_COMPONENTE,
  parseCell,
  type FilaRevision,
  type ResumenRevision,
} from '../lib/import-revision';

interface GradesImportRevisionProps {
  revision: FilaRevision[];
  resumen: ResumenRevision;
  labels: string[];
  onLabel: (indice: number, valor: string) => void;
  onCelda: (clave: string, indice: number, valor: string) => void;
  columnasDetalle: ColumnaDeNota[] | null;
  avisosScan: string[];
  corte: number;
  confirmando: boolean;
  onVolver: () => void;
  onConfirmar: () => void;
}

/** Segundo paso: tabla de revisión editable y confirmación. */
export function GradesImportRevision({
  revision,
  resumen,
  labels,
  onLabel,
  onCelda,
  columnasDetalle,
  avisosScan,
  corte,
  confirmando,
  onVolver,
  onConfirmar,
}: GradesImportRevisionProps) {
  const { dudosas, sinAsignar, celdasInvalidas, importables } = resumen;
  const cortesDelReporte = [...new Set((columnasDetalle ?? []).map((columna) => columna.corte))];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="success">{importables.length} listas para importar</Badge>
        {dudosas > 0 && <Badge tone="warning">{dudosas} dudosa(s): revísalas</Badge>}
        {sinAsignar > 0 && <Badge tone="danger">{sinAsignar} sin asignar (no se importan)</Badge>}
        {celdasInvalidas > 0 && <Badge tone="danger">{celdasInvalidas} celda(s) inválida(s)</Badge>}
      </div>
      {columnasDetalle && (
        <p className="text-caption text-muted">
          Reporte de Academusoft: cada columna va a su corte y componente. Si ya registraste
          notas de ese componente en Nexus, se promedian con estas.
        </p>
      )}
      {avisosScan.map((aviso) => (
        <p key={aviso} className="text-caption text-warning">
          {aviso}
        </p>
      ))}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-border bg-surface-alt text-left">
              <th className="px-3 py-2 text-caption font-semibold text-muted">Estudiante</th>
              <th className="px-3 py-2 text-caption font-semibold text-muted">Coincidencia</th>
              {labels.map((label, i) => {
                const detalle = columnasDetalle?.[i];
                return detalle ? (
                  <th key={i} className="px-2 py-1.5 text-left">
                    <span className="block text-caption font-semibold text-text">Corte {detalle.corte}</span>
                    <span className="block text-caption text-muted">
                      {NOMBRE_COMPONENTE[detalle.componentType]}
                    </span>
                  </th>
                ) : (
                  <th key={i} className="px-2 py-1.5">
                    <Input
                      value={label}
                      aria-label={`Etiqueta de la columna ${i + 1}`}
                      onChange={(event) => onLabel(i, event.target.value)}
                      className="h-8 w-24"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {revision.map((fila) => (
              <tr key={fila.key} className="border-b border-border last:border-0">
                <td className="px-3 py-2">
                  <p className="font-medium text-text">{fila.nombre || '—'}</p>
                  <p className="text-caption text-muted">{fila.code || fila.key}</p>
                  {fila.avisos.map((aviso) => (
                    <p key={aviso} className="text-caption text-warning">
                      {aviso}
                    </p>
                  ))}
                </td>
                <td className="px-3 py-2">
                  <Badge tone={NIVEL_BADGE[fila.nivel].tono}>{NIVEL_BADGE[fila.nivel].texto}</Badge>
                </td>
                {fila.scores.map((cell, i) => (
                  <td key={i} className="px-2 py-1.5">
                    <Input
                      value={cell}
                      aria-label={`${labels[i] ?? `Nota ${i + 1}`} de ${fila.nombre || fila.code}`}
                      aria-invalid={parseCell(cell) === 'invalida'}
                      disabled={!fila.studentId}
                      onChange={(event) => onCelda(fila.key, i, event.target.value)}
                      className="h-8 w-16 text-center"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DialogFooter>
        <Button
          variant="ghost"
          onClick={onVolver}
          disabled={confirmando}
        >
          Volver
        </Button>
        <Button
          variant="primary"
          loading={confirmando}
          disabled={importables.length === 0 || celdasInvalidas > 0}
          onClick={onConfirmar}
        >
          <Upload className="size-4" aria-hidden />
          Importar {importables.length || ''}{' '}
          {columnasDetalle
            ? `${cortesDelReporte.length > 1 ? 'a los cortes' : 'al corte'} ${cortesDelReporte.join(' y ')}`
            : `al corte ${corte}`}
        </Button>
      </DialogFooter>
    </>
  );
}
