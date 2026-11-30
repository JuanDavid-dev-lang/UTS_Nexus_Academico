import { IdCard, User } from 'lucide-react';
import { Field, Input } from '@/shared/ui';
import { SeccionFormulario } from './registro-layout';
import type { AsignarCampo, ErroresRegistro, ValoresRegistro } from '../hooks/use-formulario-registro';

interface CamposProps {
  valores: ValoresRegistro;
  errores: ErroresRegistro;
  set: AsignarCampo;
}

/** Sección 1: identificación oficial y nombres. */
export function SeccionDatosPersonales({ valores, errores, set }: CamposProps) {
  return (
    <SeccionFormulario
      numero={1}
      titulo="Datos personales"
      subtitulo="Identificación oficial y nombres tal como figuran en la institución"
      icono={User}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cédula" error={errores.cedula} required>
          {props => (
            <div className="relative flex items-center">
              <Input
                {...props}
                inputMode="numeric"
                value={valores.cedula}
                onChange={e => set('cedula', e.target.value.replace(/\D/g, ''))}
                placeholder="1098765432"
                autoFocus
                required
              />
              <IdCard className="pointer-events-none absolute right-3 size-4 text-muted/60" aria-hidden />
            </div>
          )}
        </Field>

        <Field label="Nombres" error={errores.nombres} required>
          {props => (
            <Input
              {...props}
              value={valores.nombres}
              onChange={e => set('nombres', e.target.value)}
              placeholder="María Fernanda"
              autoComplete="given-name"
              required
            />
          )}
        </Field>

        <Field label="Apellidos" error={errores.apellidos} className="sm:col-span-2" required>
          {props => (
            <Input
              {...props}
              value={valores.apellidos}
              onChange={e => set('apellidos', e.target.value)}
              placeholder="Ortiz Gómez"
              autoComplete="family-name"
              required
            />
          )}
        </Field>
      </div>
    </SeccionFormulario>
  );
}
