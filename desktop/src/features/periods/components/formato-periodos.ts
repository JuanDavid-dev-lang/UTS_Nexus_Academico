import { Loader2, Lock, Unlock } from 'lucide-react';
import type { EstadoPeriodo } from '@/domain/schemas/administracion';

export const ESTADO: Record<
  EstadoPeriodo,
  { tono: 'success' | 'warning' | 'info'; texto: string; Icono: typeof Lock }
> = {
  OPEN: { tono: 'success', texto: 'Abierto', Icono: Unlock },
  CLOSING: { tono: 'warning', texto: 'Cerrándose', Icono: Loader2 },
  CLOSED: { tono: 'info', texto: 'Cerrado', Icono: Lock },
};

export function fecha(iso: string | null): string {
  if (!iso) return '—';
  const instante = new Date(iso);
  return Number.isNaN(instante.getTime())
    ? '—'
    : instante.toLocaleString('es-CO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/** Un `AAAA-MM-DD` como «17 de diciembre de 2026», sin pasar por la zona del equipo. */
export function dia(valor: string): string {
  const [anio, mes, d] = valor.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, d)).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** El periodo que sigue: `2026-2` → `2027-1`. Solo para proponer en el formulario. */
export function siguientePeriodo(periodo: string): string {
  const [anio = 0, ciclo = 0] = periodo.split('-').map(Number);
  return ciclo >= 2 ? `${anio + 1}-1` : `${anio}-2`;
}
