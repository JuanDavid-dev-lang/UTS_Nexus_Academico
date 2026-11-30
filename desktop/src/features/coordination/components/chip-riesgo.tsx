import { Badge } from '@/shared/ui';

/** Chip de riesgo. Sin nadie en riesgo no se pinta un cero en rojo. */
export function ChipRiesgo({ cantidad }: { cantidad: number }) {
  if (cantidad === 0) return <span className="text-caption text-muted">—</span>;
  return <Badge tone={cantidad > 4 ? 'danger' : 'warning'}>{cantidad}</Badge>;
}
