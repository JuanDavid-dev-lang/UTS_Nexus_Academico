import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Button, Textarea } from '@/shared/ui';
import type { Seguimiento } from '@/domain/schemas/risk';
import { ACCION_LABEL, PROGRESO_TEXTO } from './seguimiento-constantes';

/** Cierre del episodio abierto: cómo fue, con el progreso medido a la vista. */
export function ActualizarPanel({
  episodio,
  progreso,
  nivelActual,
  enviando,
  onCerrar,
}: {
  episodio: Seguimiento;
  progreso: 'MEJORA' | 'IGUAL' | 'EMPEORA' | null;
  nivelActual: string;
  enviando: boolean;
  onCerrar: (resultado: 'BIEN' | 'NEGADO', nota: string) => void;
}) {
  const [nota, setNota] = useState('');

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-surface-alt/50 p-3">
      <h3 className="text-caption font-semibold text-text">
        Actualizar seguimiento · {ACCION_LABEL[episodio.accion]}
      </h3>

      {progreso ? (
        <p className="flex items-center gap-1.5 text-caption text-muted">
          {progreso === 'MEJORA' ? (
            <TrendingDown className="size-3.5 text-success" aria-hidden />
          ) : (
            <TrendingUp
              className={progreso === 'EMPEORA' ? 'size-3.5 text-danger' : 'size-3.5 text-muted'}
              aria-hidden
            />
          )}
          {PROGRESO_TEXTO[progreso]}: abrió en {episodio.nivelAlCrear}, hoy está en {nivelActual}.
        </p>
      ) : null}

      <Textarea
        value={nota}
        onChange={(event) => setNota(event.target.value)}
        rows={2}
        placeholder="Qué pasó: hubo charla, llegó a tutoría, no respondió…"
        aria-label="Nota del cierre"
      />

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          loading={enviando}
          disabled={enviando}
          onClick={() => onCerrar('NEGADO', nota.trim())}
        >
          Fue mal — acompañamiento negado
        </Button>
        <Button
          variant="primary"
          loading={enviando}
          disabled={enviando}
          onClick={() => onCerrar('BIEN', nota.trim())}
        >
          Fue bien
        </Button>
      </div>
    </section>
  );
}
