import { Building2, Search } from 'lucide-react';
import { Badge } from '@/shared/ui';
import type { CatalogoRegistro } from '../hooks/use-registro';

type ProgramaRegistro = CatalogoRegistro['programas'][number];

interface SelectorProgramasProps {
  /** Programas de la facultad y niveles elegidos. */
  visibles: ProgramaRegistro[];
  /** Los visibles que casan con la búsqueda. */
  filtrados: ProgramaRegistro[];
  marcados: string[];
  /** Hasta elegir facultad y nivel no hay nada que listar. */
  adscripcionCompleta: boolean;
  filtro: string;
  onFiltro: (valor: string) => void;
  onCambiar: (ids: string[]) => void;
  onMarcarTodos: () => void;
  onDesmarcar: () => void;
  error: string | undefined;
}

/** Selector de programas con búsqueda y marcado en bloque. */
export function SelectorProgramas({
  visibles: programasVisibles,
  filtrados: programasFiltrados,
  marcados,
  adscripcionCompleta,
  filtro: filtroPrograma,
  onFiltro: setFiltroPrograma,
  onCambiar,
  onMarcarTodos: seleccionarTodosProgramas,
  onDesmarcar: desmarcarTodosProgramas,
  error,
}: SelectorProgramasProps) {
  return (
    <div className="mt-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-caption font-semibold text-text">
            Programas académicos <span className="text-danger">*</span>
          </p>
          {programasVisibles.length > 0 && (
            <Badge tone={marcados.length > 0 ? 'success' : 'neutral'}>
              {marcados.length} de {programasVisibles.length} marcados
            </Badge>
          )}
        </div>

        {programasVisibles.length > 1 && (
          <div className="flex items-center gap-2 text-caption">
            <button
              type="button"
              onClick={seleccionarTodosProgramas}
              className="font-medium text-primary hover:underline"
            >
              Marcar todos
            </button>
            <span className="text-border">·</span>
            <button
              type="button"
              onClick={desmarcarTodosProgramas}
              className="text-muted hover:text-text hover:underline"
            >
              Desmarcar
            </button>
          </div>
        )}
      </div>

      {!adscripcionCompleta ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-surface-alt/50 p-4 text-center">
          <Building2 className="mx-auto size-6 text-muted/60" aria-hidden />
          <p className="mt-1.5 text-caption font-medium text-text">Adscripción pendiente</p>
          <p className="mt-0.5 text-caption text-muted">
            Elige primero la facultad y el nivel académico para listar los programas autorizados.
          </p>
        </div>
      ) : (
        <div className="flex flex-col rounded-xl border border-border bg-surface shadow-xs">
          {programasVisibles.length > 4 && (
            <div className="border-b border-border p-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted" />
                <input
                  type="text"
                  placeholder="Buscar programa…"
                  value={filtroPrograma}
                  onChange={e => setFiltroPrograma(e.target.value)}
                  className="w-full rounded-lg bg-surface-alt py-1.5 pl-8 pr-3 text-caption text-text placeholder:text-muted focus:outline-hidden"
                />
              </div>
            </div>
          )}

          <div className="flex max-h-56 flex-col gap-1 overflow-y-auto p-2">
            {programasFiltrados.length === 0 ? (
              <p className="p-4 text-center text-caption text-muted">
                No se encontraron programas con esa búsqueda.
              </p>
            ) : (
              programasFiltrados.map(p => {
                const marcado = marcados.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-body transition-colors ${
                      marcado
                        ? 'bg-primary/5 text-text font-medium'
                        : 'text-muted hover:bg-surface-alt hover:text-text'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={marcado}
                      onChange={e =>
                        onCambiar(
                          e.target.checked ? [...marcados, p.id] : marcados.filter(x => x !== p.id),
                        )
                      }
                    />
                    <span className="flex-1 text-caption leading-tight sm:text-body">{p.nombre}</span>
                    <span className="shrink-0 text-caption font-mono text-muted/60">{p.id}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
      {error && <p className="mt-1.5 text-caption text-danger">{error}</p>}
    </div>
  );
}
