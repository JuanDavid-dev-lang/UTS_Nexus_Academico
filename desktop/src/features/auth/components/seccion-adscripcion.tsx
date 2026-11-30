import { GraduationCap } from 'lucide-react';
import { Field, NativeSelect } from '@/shared/ui';
import type { FacultadId } from '@/domain/schemas/academic';
import type { CatalogoRegistro } from '../hooks/use-registro';
import type { useFormularioRegistro } from '../hooks/use-formulario-registro';
import { SeccionFormulario } from './registro-layout';
import { CampoInstitucion } from './campo-institucion';
import { SelectorNiveles } from './selector-niveles';
import { SelectorProgramas } from './selector-programas';

interface SeccionAdscripcionProps {
  catalogo: CatalogoRegistro;
  formulario: ReturnType<typeof useFormularioRegistro>;
}

/** Sección 2: institución, sede, facultad, niveles y programas encadenados. */
export function SeccionAdscripcion({ catalogo, formulario }: SeccionAdscripcionProps) {
  const { valores, errores, set } = formulario;
  const { sedes, facultades, niveles, instituciones } = catalogo;

  return (
    <SeccionFormulario
      numero={2}
      titulo="Dónde enseñas"
      subtitulo="Sede, facultad y programas a los que estás vinculado en el periodo"
      icono={GraduationCap}
    >
      <CampoInstitucion
        valores={valores}
        errores={errores}
        set={set}
        instituciones={instituciones ?? []}
        onInstitucion={formulario.cambiarInstitucion}
      />

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Sede institucional" error={errores.sede} required>
          {props => (
            <NativeSelect
              {...props}
              value={valores.sede}
              onChange={e => set('sede', e.target.value)}
              required
            >
              <option value="">Elige la sede…</option>
              {sedes.map(s => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>

        <Field label="Facultad" error={errores.facultad} required>
          {props => (
            <NativeSelect
              {...props}
              value={valores.facultad}
              onChange={e => formulario.cambiarFacultad(e.target.value as FacultadId | '')}
              required
            >
              <option value="">Elige la facultad…</option>
              {facultades.map(f => (
                <option key={f.id} value={f.id}>
                  {f.nombre}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>

      <SelectorNiveles
        niveles={niveles}
        seleccionados={valores.niveles}
        error={errores.niveles}
        onAlternar={formulario.alternarNivel}
      />

      <SelectorProgramas
        visibles={formulario.programasVisibles}
        filtrados={formulario.programasFiltrados}
        marcados={valores.programas}
        adscripcionCompleta={Boolean(valores.facultad) && valores.niveles.length > 0}
        filtro={formulario.filtroPrograma}
        onFiltro={formulario.setFiltroPrograma}
        onCambiar={(ids) => set('programas', ids)}
        onMarcarTodos={formulario.seleccionarTodosProgramas}
        onDesmarcar={formulario.desmarcarTodosProgramas}
        error={errores.programas}
      />
    </SeccionFormulario>
  );
}
