import { Input, Field, NativeSelect } from '@/shared/ui';
import { OTRA_INSTITUCION } from '@/domain/schemas/academic';
import type { CatalogoRegistro } from '../hooks/use-registro';
import type { AsignarCampo, ErroresRegistro, ValoresRegistro } from '../hooks/use-formulario-registro';

interface CamposProps {
  valores: ValoresRegistro;
  errores: ErroresRegistro;
  set: AsignarCampo;
}

interface CampoInstitucionProps extends CamposProps {
  instituciones: CatalogoRegistro['instituciones'];
  onInstitucion: (valor: string) => void;
}

/**
 * La institución va primero: sede y facultad son de las UTS, y no significan
 * nada para quien está pidiendo cuenta en otra.
 */
export function CampoInstitucion({ valores, errores, set, instituciones, onInstitucion }: CampoInstitucionProps) {
  return (
    <Field label="Institución" error={errores.institutionId} required>
      {props => {
        if (instituciones.length === 0) {
          return (
            <Input
              {...props}
              value={valores.institucionSolicitada}
              onChange={e => {
                set('institucionSolicitada', e.target.value);
                set('institutionId', '');
              }}
              placeholder="Nombre de tu institución"
              required
            />
          );
        }
        return (
          <div className="flex flex-col gap-2">
            <NativeSelect
              {...props}
              value={valores.institutionId}
              onChange={e => onInstitucion(e.target.value)}
              required
            >
              <option value="">Elige tu institución…</option>
              {instituciones.map(inst => (
                <option key={inst.institutionId} value={inst.institutionId}>
                  {inst.nombre}
                </option>
              ))}
              <option value={OTRA_INSTITUCION}>Otra institución (no está en la lista)</option>
            </NativeSelect>
            {valores.institutionId === OTRA_INSTITUCION && (
              <Input
                value={valores.institucionSolicitada}
                onChange={e => set('institucionSolicitada', e.target.value)}
                placeholder="Escribe el nombre de tu institución"
                aria-label="Nombre de la institución"
              />
            )}
          </div>
        );
      }}
    </Field>
  );
}
