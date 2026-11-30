import { useState } from 'react';
import { Button, NativeSelect, Textarea } from '@/shared/ui';
import type { AccionSeguimiento } from '@/domain/schemas/risk';
import { ACCIONES } from './seguimiento-constantes';

/** Apertura de un episodio, con la advertencia si ya hubo un NEGADO. */
export function AbrirPanel({
  sugerirTutoria,
  huboNegado,
  enviando,
  onCrear,
}: {
  /** Un corte por debajo de 3.0: la acción que se propone es la tutoría. */
  sugerirTutoria: boolean;
  huboNegado: boolean;
  enviando: boolean;
  onCrear: (accion: AccionSeguimiento, nota: string) => void;
}) {
  const [accion, setAccion] = useState<AccionSeguimiento>(sugerirTutoria ? 'TUTORIA' : 'LLAMADA');
  const [nota, setNota] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  function enviar() {
    if (huboNegado && !confirmando) {
      setConfirmando(true);
      return;
    }
    setConfirmando(false);
    onCrear(accion, nota.trim());
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-border bg-surface-alt/50 p-3">
      <h3 className="text-caption font-semibold text-text">Abrir seguimiento</h3>

      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          value={accion}
          onChange={(event) => setAccion(event.target.value as AccionSeguimiento)}
          aria-label="Qué se va a hacer"
          className="h-9 w-auto"
        >
          {ACCIONES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </NativeSelect>
        <span className="text-caption text-muted">
          Mañana te llegará un recordatorio para registrar cómo fue.
        </span>
      </div>

      <Textarea
        value={nota}
        onChange={(event) => setNota(event.target.value)}
        rows={2}
        placeholder="Contexto: qué se acordó, a qué tutoría se envía…"
        aria-label="Nota del seguimiento"
      />

      {confirmando ? (
        <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3">
          <p className="text-caption text-warning">
            Este estudiante ya estuvo en acompañamiento pero fue negado. ¿Deseas realizarlo de
            todas formas?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" loading={enviando} onClick={enviar}>
              Sí, abrir de todas formas
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="primary" loading={enviando} disabled={enviando} onClick={enviar}>
            Abrir seguimiento
          </Button>
        </div>
      )}
    </section>
  );
}
