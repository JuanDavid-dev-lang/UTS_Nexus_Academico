import { useMemo, useState } from 'react';
import {
  OTRA_INSTITUCION,
  solicitudRegistroSchema,
  type FacultadId,
  type NivelId,
  type SolicitudRegistro,
} from '@/domain/schemas/academic';
import type { CatalogoRegistro } from './use-registro';

export type ErroresRegistro = Partial<Record<keyof SolicitudRegistro, string>>;

export const VALORES_VACIOS_REGISTRO = {
  cedula: '',
  nombres: '',
  apellidos: '',
  sede: '',
  facultad: '',
  niveles: [] as NivelId[],
  programas: [] as string[],
  institutionId: '',
  institucionSolicitada: '',
  email: '',
  password: '',
  aceptaAvisoUso: false,
};

export type ValoresRegistro = typeof VALORES_VACIOS_REGISTRO;
export type AsignarCampo = <K extends keyof ValoresRegistro>(
  campo: K,
  valor: ValoresRegistro[K],
) => void;

/**
 * Estado del formulario de registro y sus reglas encadenadas: la facultad y los
 * niveles marcados deciden qué programas se ofrecen, y al cambiarlos se
 * descartan los programas que dejan de ser válidos.
 */
export function useFormularioRegistro(catalogo: CatalogoRegistro | undefined) {
  const [valores, setValores] = useState(VALORES_VACIOS_REGISTRO);
  const [errores, setErrores] = useState<ErroresRegistro>({});
  const [filtroPrograma, setFiltroPrograma] = useState('');

  const programasVisibles = useMemo(() => {
    if (!catalogo || !valores.facultad) return [];
    return catalogo.programas.filter(
      (p) => p.facultad === valores.facultad && valores.niveles.includes(p.nivel),
    );
  }, [catalogo, valores.facultad, valores.niveles]);

  const programasFiltrados = useMemo(() => {
    const q = filtroPrograma.trim().toLowerCase();
    if (!q) return programasVisibles;
    return programasVisibles.filter((p) => p.nombre.toLowerCase().includes(q));
  }, [programasVisibles, filtroPrograma]);

  const set: AsignarCampo = (campo, valor) => {
    setValores((previos) => ({ ...previos, [campo]: valor }));
    setErrores((previos) => ({ ...previos, [campo]: undefined }));
  };

  /** Al cambiar facultad o nivel se descartan los programas que dejan de ser válidos. */
  function depurarProgramas(facultad: string, niveles: NivelId[]) {
    if (!catalogo) return [];
    return valores.programas.filter((id) => {
      const programa = catalogo.programas.find((p) => p.id === id);
      return programa && programa.facultad === facultad && niveles.includes(programa.nivel);
    });
  }

  function cambiarInstitucion(valor: string) {
    setValores((previos) => ({
      ...previos,
      institutionId: valor,
      institucionSolicitada: valor === OTRA_INSTITUCION ? previos.institucionSolicitada : '',
    }));
    setErrores((previos) => ({ ...previos, institutionId: undefined }));
  }

  function cambiarFacultad(facultad: FacultadId | '') {
    setValores((previos) => ({
      ...previos,
      facultad,
      programas: depurarProgramas(facultad, previos.niveles),
    }));
    setErrores((previos) => ({ ...previos, facultad: undefined }));
  }

  function alternarNivel(nivel: NivelId) {
    const marcados = valores.niveles.includes(nivel)
      ? valores.niveles.filter((x) => x !== nivel)
      : [...valores.niveles, nivel];
    setValores((previos) => ({
      ...previos,
      niveles: marcados,
      programas: depurarProgramas(previos.facultad, marcados),
    }));
    setErrores((previos) => ({ ...previos, niveles: undefined }));
  }

  function seleccionarTodosProgramas() {
    set(
      'programas',
      programasVisibles.map((p) => p.id),
    );
  }

  function desmarcarTodosProgramas() {
    set('programas', []);
  }

  /** Valida y arma lo que viaja; `null` si hay errores (quedan en `errores`). */
  function validar(): SolicitudRegistro | null {
    const parsed = solicitudRegistroSchema.safeParse(valores);
    if (!parsed.success) {
      const nuevos: ErroresRegistro = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0] as keyof SolicitudRegistro;
        nuevos[campo] ??= issue.message;
      }
      setErrores(nuevos);
      return null;
    }
    // Exactamente uno de los dos viaja: `JSON.stringify` descarta las claves
    // en `undefined`, así que el otro ni siquiera llega vacío.
    const eligioInstitucion =
      parsed.data.institutionId && parsed.data.institutionId !== OTRA_INSTITUCION;
    return {
      ...parsed.data,
      institutionId: eligioInstitucion ? parsed.data.institutionId : undefined,
      institucionSolicitada: eligioInstitucion
        ? undefined
        : parsed.data.institucionSolicitada?.trim() || undefined,
    };
  }

  return {
    valores,
    errores,
    set,
    filtroPrograma,
    setFiltroPrograma,
    programasVisibles,
    programasFiltrados,
    cambiarInstitucion,
    cambiarFacultad,
    alternarNivel,
    seleccionarTodosProgramas,
    desmarcarTodosProgramas,
    validar,
  };
}
