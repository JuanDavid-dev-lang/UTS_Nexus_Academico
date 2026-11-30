import { AVISO_USO_PARRAFOS, AVISO_USO_TITULO } from '@/domain/usage/aviso-uso';

/** Aviso de uso y privacidad: visible y aceptado antes de enviar. */
export function AvisoUsoRegistro({
  aceptado,
  error,
  onCambiar,
}: {
  aceptado: boolean;
  error: string | undefined;
  onCambiar: (aceptado: boolean) => void;
}) {
  return (
    <div className="rounded-card border border-border bg-surface p-5">
      <h2 className="text-body font-semibold text-text">{AVISO_USO_TITULO}</h2>
      <div className="mt-2 flex flex-col gap-2 text-caption text-muted">
        {AVISO_USO_PARRAFOS.map((parrafo) => (
          <p key={parrafo}>{parrafo}</p>
        ))}
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-3 text-body text-text">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-primary"
          checked={aceptado}
          onChange={(e) => onCambiar(e.target.checked)}
        />
        He leído el aviso de uso y privacidad
      </label>
      {error ? (
        <p role="alert" className="mt-1 text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
