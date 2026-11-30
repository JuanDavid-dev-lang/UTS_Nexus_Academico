import { useState } from 'react';
import { Button, Dialog, DialogContent, DialogFooter, Field, Textarea } from '@/shared/ui';
import type { Periodo } from '@/domain/schemas/administracion';
import { useReabrirPeriodo } from '../hooks/use-periods';

/** Reapertura de un periodo cerrado; el motivo es obligatorio y queda en la traza. */
export function ReaperturaDialog({
  periodo,
  onClose,
}: {
  periodo: Periodo | null;
  onClose: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const reabrir = useReabrirPeriodo(() => {
    onClose();
    setMotivo('');
  });

  return (
    <Dialog open={Boolean(periodo)} onOpenChange={(abierto) => (abierto ? null : onClose())}>
      <DialogContent
        title={`Reabrir el periodo ${periodo?.period ?? ''}`}
        description="La fotografía anterior NO se borra: queda su versión y su traza. El motivo es obligatorio."
      >
        <Field
          label="Motivo de la reapertura"
          hint="Mínimo 10 caracteres. Es lo que explicará, dentro de un año, por qué el consolidado cambió."
          required
        >
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              maxLength={500}
              value={motivo}
              onChange={(evento) => setMotivo(evento.target.value)}
            />
          )}
        </Field>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={motivo.trim().length < 10}
            loading={reabrir.isPending}
            onClick={() =>
              periodo && reabrir.mutate({ period: periodo.period, razon: motivo.trim() })
            }
          >
            Reabrir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
