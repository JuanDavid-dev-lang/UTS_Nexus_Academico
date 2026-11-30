import { useRef } from 'react';
import { AlertTriangle, FileUp } from 'lucide-react';
import { Badge, Button, DialogFooter, Textarea } from '@/shared/ui';
import type { GradesParseResult } from '@/domain/grades/parse-grades';
import { contar } from '@/shared/lib/format';

interface GradesImportEntradaProps {
  text: string;
  onText: (valor: string) => void;
  parsed: GradesParseResult;
  leyendo: boolean;
  onArchivo: (archivo: File | undefined) => void;
  puedeRevisar: boolean;
  onRevisar: () => void;
  onCancelar: () => void;
}

/** Primer paso: pegar texto o abrir un archivo, con el resumen de lo que se entendió. */
export function GradesImportEntrada({
  text,
  onText,
  parsed,
  leyendo,
  onArchivo,
  puedeRevisar,
  onRevisar,
  onCancelar,
}: GradesImportEntradaProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="flex items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.txt,.tsv,.xlsx,.xls,.pdf,image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            onArchivo(file);
          }}
        />
        <Button variant="secondary" size="sm" loading={leyendo} onClick={() => fileInput.current?.click()}>
          <FileUp className="size-4" aria-hidden />
          Abrir Excel, CSV, PDF o foto
        </Button>
        <span className="text-caption text-muted">o pega las notas abajo</span>
      </div>

      <Textarea
        value={text}
        onChange={(event) => onText(event.target.value)}
        rows={8}
        spellCheck={false}
        placeholder={'1098765432;Pepito Pérez;4,5;3.0\n1098765433;Ana Gómez;3.8;2.5'}
        aria-label="Notas pegadas"
      />
      <p className="text-caption text-muted">
        Una línea por estudiante: cédula y una o más notas de 0 a 5 (el nombre es opcional).
        Sirve punto y coma, coma o tabulación. El PDF «Ver Calificaciones» de Academusoft se
        abre tal cual: cada columna va sola a su corte y componente.
      </p>

      {text.trim().length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-alt p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={parsed.rows.length > 0 ? 'success' : 'neutral'}>
              {contar(parsed.rows.length, 'fila')} · {contar(parsed.columns, 'columna de nota', 'columnas de nota')}
            </Badge>
            {parsed.duplicates > 0 && <Badge tone="warning">{parsed.duplicates} cédula(s) repetida(s)</Badge>}
            {parsed.errors.length > 0 && <Badge tone="danger">{parsed.errors.length} línea(s) con problema</Badge>}
          </div>
          {parsed.errors.length > 0 && (
            <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto">
              {parsed.errors.map((error) => (
                <li key={error.line} className="flex items-start gap-2 text-caption text-danger">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    Línea {error.line}: {error.reason} <span className="text-muted">«{error.raw}»</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <DialogFooter>
        <Button variant="ghost" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          disabled={!puedeRevisar}
          onClick={onRevisar}
        >
          Revisar {parsed.rows.length || ''}
        </Button>
      </DialogFooter>
    </>
  );
}
