import { Phone } from 'lucide-react';
import { Badge } from '@/shared/ui';
import { formatDate } from '@/shared/lib/format';
import type { Seguimiento } from '@/domain/schemas/risk';
import { ACCION_LABEL, ESTADO_LABEL, ESTADO_TONO } from './seguimiento-constantes';

export function EpisodioFila({ episodio }: { episodio: Seguimiento }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
      <Phone className="size-3.5 shrink-0 text-muted" aria-hidden />
      <span className="text-caption font-medium text-text">{ACCION_LABEL[episodio.accion]}</span>
      {episodio.creadoEn ? (
        <span className="text-caption tabular-nums text-muted">{formatDate(episodio.creadoEn)}</span>
      ) : null}
      <span className="min-w-0 flex-1 truncate text-caption text-muted">
        {episodio.estado === 'EN_CURSO' ? episodio.nota : episodio.notaCierre || episodio.nota}
      </span>
      {episodio.nivelAlCerrar ? (
        <span className="text-caption tabular-nums text-muted">
          {episodio.nivelAlCrear} → {episodio.nivelAlCerrar}
        </span>
      ) : null}
      <Badge tone={ESTADO_TONO[episodio.estado]}>{ESTADO_LABEL[episodio.estado]}</Badge>
    </div>
  );
}
