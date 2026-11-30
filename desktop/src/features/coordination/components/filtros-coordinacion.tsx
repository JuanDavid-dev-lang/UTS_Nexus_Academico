import { Card, CardContent, Field, Input, NativeSelect } from '@/shared/ui';

interface FiltrosCoordinacionProps {
  period: string;
  onPeriod: (valor: string) => void;
  periodos: string[];
  programa: string;
  onPrograma: (valor: string) => void;
  programas: { id: string; nombre: string }[];
  alcanceTotal: boolean;
  q: string;
  onQ: (valor: string) => void;
}

/** Filtros: uno solo para los tres cortes. */
export function FiltrosCoordinacion({
  period,
  onPeriod,
  periodos,
  programa,
  onPrograma,
  programas,
  alcanceTotal,
  q,
  onQ,
}: FiltrosCoordinacionProps) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 p-4">
        <Field label="Periodo" className="w-40">
          {(props) => (
            <NativeSelect
              {...props}
              value={period}
              onChange={(event) => onPeriod(event.target.value)}
            >
              {periodos.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
              <option value="">Todos</option>
            </NativeSelect>
          )}
        </Field>

        <Field label="Programa" className="min-w-64 max-w-md flex-1">
          {(props) => (
            <NativeSelect
              {...props}
              value={programa}
              onChange={(event) => onPrograma(event.target.value)}
            >
              <option value="">
                {alcanceTotal ? 'Todos los programas' : 'Todos mis programas'}
              </option>
              {programas.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.nombre}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>

        <Field label="Buscar" className="min-w-56 flex-1 max-w-sm">
          {(props) => (
            <Input
              {...props}
              value={q}
              onChange={(event) => onQ(event.target.value)}
              placeholder="Materia, código o docente"
            />
          )}
        </Field>
      </CardContent>
    </Card>
  );
}
