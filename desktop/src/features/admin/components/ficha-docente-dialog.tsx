import { BookOpen } from 'lucide-react';
import { Badge, Button, Dialog, DialogContent, DialogFooter } from '@/shared/ui';
import type { ProfesorAdmin } from '@/domain/schemas/academic';
import type { Subject } from '@/domain/schemas/academic';

interface FichaDocenteDialogProps {
  docente: ProfesorAdmin | null;
  materias: Subject[];
  onClose: () => void;
}

/** Previsualización de un docente: datos personales, estado y materias asignadas. */
export function FichaDocenteDialog({ docente: previewProf, materias: previewProfSubjects, onClose }: FichaDocenteDialogProps) {
  return (
    <Dialog open={previewProf !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Ficha del Docente: ${previewProf ? `${previewProf.nombres} ${previewProf.apellidos}` : ''}`}
        description="Previsualización detallada de datos personales, estado de cuenta y materias asignadas en el sistema."
        className="max-w-2xl"
      >
        {previewProf && (
          <div className="flex flex-col gap-4 py-2">
            {/* Resumen personal */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-alt/50 p-4 sm:grid-cols-2">
              <div>
                <span className="text-caption text-muted">Nombre completo:</span>
                <p className="font-medium text-text">{previewProf.apellidos}, {previewProf.nombres}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Documento / Cédula:</span>
                <p className="tabular text-body text-text">{previewProf.cedula || 'Sin cédula'}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Correo institucional:</span>
                <p className="text-body text-text">{previewProf.userId?.email ?? 'No registrado'}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Estado de Aprobación:</span>
                <div className="mt-0.5">
                  <Badge tone={previewProf.estado === 'APROBADO' ? 'success' : 'warning'}>
                    {previewProf.estado}
                  </Badge>
                </div>
              </div>
              <div>
                <span className="text-caption text-muted">Director de Trabajo de Grado:</span>
                <p className="text-body text-text">{previewProf.esDirectorTrabajoGrado ? 'Sí (Habilitado)' : 'No'}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Programas asignados:</span>
                <p className="text-body text-text">
                  {previewProf.programas.length > 0 ? previewProf.programas.join(', ') : 'Docente institucional'}
                </p>
              </div>
            </div>

            {/* Materias del docente */}
            <div>
              <h4 className="flex items-center gap-2 text-body font-semibold text-text">
                <BookOpen className="size-4 text-primary" aria-hidden />
                Materias asignadas a este docente ({previewProfSubjects.length})
              </h4>
              {previewProfSubjects.length === 0 ? (
                <p className="mt-2 text-caption text-muted italic">
                  Este docente no tiene materias registradas en la base de datos para este periodo.
                </p>
              ) : (
                <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border">
                  <table className="w-full text-left text-caption">
                    <thead className="bg-surface-alt text-muted">
                      <tr>
                        <th className="p-2">Código</th>
                        <th className="p-2">Nombre</th>
                        <th className="p-2">Periodo</th>
                        <th className="p-2 text-center">Créditos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {previewProfSubjects.map((s) => (
                        <tr key={s._id} className="hover:bg-surface-alt/40">
                          <td className="tabular p-2 font-medium text-text">{s.code}</td>
                          <td className="p-2 text-text">{s.name}</td>
                          <td className="p-2 text-muted">{s.period}</td>
                          <td className="tabular p-2 text-center">{s.credits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onClose()}>
            Cerrar previsualización
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
