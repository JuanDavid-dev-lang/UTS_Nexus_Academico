import { Badge, Button, Dialog, DialogContent, DialogFooter } from '@/shared/ui';
import type { UsuarioPersonal } from '@/domain/schemas/users';

/** Previsualización de una cuenta: autenticación, rol y alcance. */
export function FichaCuentaDialog({
  cuenta: previewUser,
  onClose,
}: {
  cuenta: UsuarioPersonal | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={previewUser !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Ficha de Cuenta: ${previewUser?.fullName ?? ''}`}
        description="Detalles de autenticación, rol de seguridad y alcance de la cuenta."
        className="max-w-lg"
      >
        {previewUser && (
          <div className="flex flex-col gap-3 py-2">
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-alt/50 p-4">
              <div>
                <span className="text-caption text-muted">Nombre de Usuario:</span>
                <p className="font-semibold text-text">{previewUser.fullName}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Correo electrónico:</span>
                <p className="text-body text-text">{previewUser.email}</p>
              </div>
              <div>
                <span className="text-caption text-muted">Rol asignado:</span>
                <div className="mt-1">
                  <Badge tone="primary">{previewUser.role}</Badge>
                </div>
              </div>
              <div>
                <span className="text-caption text-muted">Institución:</span>
                <p className="text-body text-text">
                  {previewUser.role === 'ADMIN'
                    ? 'Todas las instituciones'
                    : (previewUser.institucion?.nombre ?? 'Sin institución asignada')}
                </p>
              </div>
              <div>
                <span className="text-caption text-muted">Programas con alcance:</span>
                <p className="text-body text-text">
                  {previewUser.programas.length > 0
                    ? previewUser.programas.join(', ')
                    : 'Alcance total o sin restricción'}
                </p>
              </div>
              <div>
                <span className="text-caption text-muted">Identificador de cuenta:</span>
                <p className="font-mono text-caption text-muted">{previewUser.id}</p>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onClose()}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
