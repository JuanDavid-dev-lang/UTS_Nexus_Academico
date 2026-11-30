import { Award, BookOpen, Check } from 'lucide-react';
import type { NivelId } from '@/domain/schemas/academic';
import type { CatalogoRegistro } from '../hooks/use-registro';

interface SelectorNivelesProps {
  niveles: CatalogoRegistro['niveles'];
  seleccionados: NivelId[];
  error: string | undefined;
  onAlternar: (nivel: NivelId) => void;
}

/** Selector interactivo de nivel: uno o ambos. */
export function SelectorNiveles({ niveles, seleccionados, error, onAlternar }: SelectorNivelesProps) {
  return (
    <div className="mt-2">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-caption font-semibold text-text">
          Nivel en el que dictas <span className="text-danger">*</span>
        </p>
        <span className="text-caption text-muted">Puedes elegir uno o ambos</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {niveles.map(n => {
          const seleccionado = seleccionados.includes(n.id as NivelId);
          const IconoNivel = n.id === 'TECNOLOGICO' ? BookOpen : Award;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => onAlternar(n.id as NivelId)}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                seleccionado
                  ? 'border-primary bg-primary/8 text-primary shadow-xs font-semibold'
                  : 'border-border bg-surface text-muted hover:border-border-hover hover:text-text'
              }`}
            >
              <div
                className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors ${
                  seleccionado ? 'bg-primary text-white' : 'bg-surface-alt text-muted'
                }`}
              >
                {seleccionado ? <Check className="size-4" /> : <IconoNivel className="size-4" />}
              </div>
              <span className="text-body">{n.nombre}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-caption text-danger">{error}</p>}
    </div>
  );
}
