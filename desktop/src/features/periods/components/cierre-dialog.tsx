import { CheckCircle2 } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogFooter } from '@/shared/ui';
import type { Periodo } from '@/domain/schemas/administracion';
import { useCerrarPeriodo } from '../hooks/use-periods';

/** Confirmación del cierre: enumera lo que implica antes de ejecutarlo. */
export function CierreDialog({
  periodo,
  onClose,
}: {
  periodo: Periodo | null;
  onClose: () => void;
}) {
  const cerrar = useCerrarPeriodo(onClose);

  return (
    <Dialog open={Boolean(periodo)} onOpenChange={(abierto) => (abierto ? null : onClose())}>
      <DialogContent
        title={`Cerrar el periodo ${periodo?.period ?? ''}`}
        description="Es la operación más consecuente de la aplicación. Lee lo que implica antes de continuar."
      >
        <ul className="flex flex-col gap-2 text-body text-muted">
          <li>· Notas, asistencia y matrículas de ese semestre dejan de admitir cambios.</li>
          <li>· Se congela una fotografía por estudiante y materia con el consolidado oficial.</li>
          <li>· Horarios, actividades y avisos siguen siendo editables.</li>
          <li>· Queda registrado quién lo cerró y cuándo.</li>
          <li>
            · Si el proceso se interrumpe, el periodo queda «cerrándose» y se puede retomar:
            nunca queda cerrado con la fotografía a medias.
          </li>
        </ul>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={cerrar.isPending}
            onClick={() => periodo && cerrar.mutate(periodo.period)}
          >
            <CheckCircle2 className="size-4" aria-hidden />
            Cerrar periodo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
