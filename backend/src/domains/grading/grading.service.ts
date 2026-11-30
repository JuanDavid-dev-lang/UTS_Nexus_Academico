/**
 * Motor de calificación canónico de UTS Académico.
 *
 * ÚNICA fuente de verdad para el cálculo de notas. Ni el escritorio ni la app
 * móvil deben recalcular: consumen los endpoints que exponen estas funciones.
 *
 * Reglas académicas (UTS):
 *  - Cada corte se compone de: 30% trabajos + 60% parciales + 10% autoevaluación.
 *  - La nota final pondera los cortes: Corte 1 = 33%, Corte 2 = 33%, Corte 3 = 34%.
 *  - Escala 0.0 – 5.0; se aprueba con 3.0.
 *
 * Funciones puras y sin dependencias de I/O: 100% testeables.
 */

export type ComponenteTipo = 'TRABAJOS' | 'PARCIALES' | 'AUTOEVALUACION';
export type CorteNumero = 1 | 2 | 3;

/** Configuración académica. Centralizada para evitar "números mágicos" dispersos. */
export const RUBRICA = {
  COMPONENTES: {
    TRABAJOS: 0.3,
    PARCIALES: 0.6,
    AUTOEVALUACION: 0.1,
  } as Record<ComponenteTipo, number>,
  CORTES: {
    1: 0.33,
    2: 0.33,
    3: 0.34,
  } as Record<CorteNumero, number>,
  NOTA_APROBACION: 3.0,
  NOTA_MINIMA: 0.0,
  NOTA_MAXIMA: 5.0,
} as const;

/** Una nota individual capturada por el docente. */
export type NotaComponente = {
  corte: CorteNumero;
  tipo: ComponenteTipo;
  score: number;
  /**
   * Identidad de la nota concreta. Son opcionales porque el motor calcula igual
   * sin ellas —solo necesita `score`— pero sin ellas el cliente recibe un
   * promedio anónimo: puede decir «Trabajos: 4.2 de 3 notas» y no cuáles, así
   * que no hay forma de corregir la que está mal sin salir a otra pantalla.
   */
  id?: string;
  label?: string;
  /**
   * Peso RELATIVO dentro de su componente. Un parcial teórico con 60 y uno
   * práctico con 40 pesan 60 % y 40 % de «Parciales»; sin peso vale 1, así
   * que un componente donde nadie puso pesos sigue siendo el promedio simple
   * de siempre. Es relativo y no un porcentaje para que 60/40, 6/4 y 3/2
   * signifiquen lo mismo y para que añadir una nota no obligue a recuadrar
   * las demás.
   */
  weight?: number;
};

/** Una nota tal y como se le muestra al docente dentro de su componente. */
export type NotaDetalle = {
  id: string;
  label: string;
  score: number;
  /** Peso relativo con el que entró (1 si no se indicó). */
  weight: number;
  /** Fracción del componente que representa: weight ÷ suma de pesos. */
  pesoRelativo: number;
};

export type ResumenComponente = {
  tipo: ComponenteTipo;
  peso: number;
  /** Promedio de las notas capturadas de ese tipo en el corte (0 si no hay). */
  promedio: number;
  /** Cantidad de notas capturadas de ese tipo. */
  registros: number;
  /** Aporte del componente a la nota del corte (promedio * peso). */
  aporte: number;
  /**
   * Las notas que produjeron ese promedio, en el orden en que llegaron.
   * `registros` es su cantidad: se conserva porque es lo que ya consumían los
   * clientes y porque un resumen no debería obligar a contar un array.
   */
  notas: NotaDetalle[];
};

export type ResumenCorte = {
  corte: CorteNumero;
  peso: number;
  nota: number;
  aporteFinal: number;
  completo: boolean;
  componentes: ResumenComponente[];
};

export type ResumenNotaFinal = {
  notaFinal: number;
  aprobado: boolean;
  /** true solo si los 3 cortes tienen sus 3 componentes con al menos una nota. */
  completo: boolean;
  cortes: ResumenCorte[];
};

function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Recorta una nota al rango 0–5. Exportada: la importación masiva la reutiliza. */
export function acotar(valor: number): number {
  if (Number.isNaN(valor)) return 0;
  return Math.min(RUBRICA.NOTA_MAXIMA, Math.max(RUBRICA.NOTA_MINIMA, valor));
}

/** Peso efectivo de una nota: el indicado si es positivo y finito, 1 si no. */
export function pesoDeNota(nota: Pick<NotaComponente, 'weight'>): number {
  const peso = nota.weight;
  return typeof peso === 'number' && Number.isFinite(peso) && peso > 0 ? peso : 1;
}

/**
 * Calcula el resumen de un único corte a partir de sus notas.
 *
 * Si un tipo tiene varias notas se promedian **ponderadas por su peso
 * relativo**; con todos los pesos en 1 (lo que hay cuando nadie los indicó) es
 * el promedio simple. Si no tiene ninguna, aporta 0.
 */
export function calcularCorte(corte: CorteNumero, notas: NotaComponente[]): ResumenCorte {
  const delCorte = notas.filter(n => n.corte === corte);

  const componentes: ResumenComponente[] = (
    Object.keys(RUBRICA.COMPONENTES) as ComponenteTipo[]
  ).map(tipo => {
    const peso = RUBRICA.COMPONENTES[tipo];
    const registros = delCorte.filter(n => n.tipo === tipo);
    const sumaPesos = registros.reduce((sum, n) => sum + pesoDeNota(n), 0);
    const promedio = registros.length
      ? acotar(registros.reduce((sum, n) => sum + n.score * pesoDeNota(n), 0) / sumaPesos)
      : 0;
    return {
      tipo,
      peso,
      promedio: redondear(promedio),
      registros: registros.length,
      aporte: redondear(promedio * peso),
      notas: registros.map((n, indice) => ({
        // Sin id de origen se sintetiza uno estable dentro del corte: el cliente
        // necesita una clave para listar, y una nota sin persistir todavía no
        // tiene _id.
        id: n.id ?? `${corte}-${tipo}-${indice}`,
        label: n.label?.trim() || 'Nota',
        score: n.score,
        weight: pesoDeNota(n),
        pesoRelativo: Math.round((pesoDeNota(n) / sumaPesos) * 10000) / 10000,
      })),
    };
  });

  const nota = acotar(componentes.reduce((sum, c) => sum + c.promedio * c.peso, 0));
  const completo = componentes.every(c => c.registros > 0);
  const peso = RUBRICA.CORTES[corte];

  return {
    corte,
    peso,
    nota: redondear(nota),
    aporteFinal: redondear(nota * peso),
    completo,
    componentes,
  };
}

/**
 * Calcula la nota final ponderando los 3 cortes (33/33/34).
 * Recibe TODAS las notas de un estudiante en una materia/periodo.
 */
export function calcularNotaFinal(notas: NotaComponente[]): ResumenNotaFinal {
  const cortes = ([1, 2, 3] as CorteNumero[]).map(c => calcularCorte(c, notas));
  const notaFinal = acotar(cortes.reduce((sum, c) => sum + c.aporteFinal, 0));
  const completo = cortes.every(c => c.completo);

  return {
    notaFinal: redondear(notaFinal),
    aprobado: notaFinal >= RUBRICA.NOTA_APROBACION,
    completo,
    cortes,
  };
}

/**
 * Promedio PARCIAL: promedio ponderado considerando SOLO los cortes que ya
 * tienen alguna nota, renormalizando sus pesos. Refleja el desempeño actual del
 * estudiante a mitad de semestre sin castigarlo por cortes aún no calificados
 * (a diferencia de la nota final, que cuenta como 0 lo no calificado).
 */
export function calcularPromedioParcial(notas: NotaComponente[]): {
  promedio: number;
  cortesConNota: number;
} {
  const cortes = ([1, 2, 3] as CorteNumero[]).map(c => calcularCorte(c, notas));
  const conNota = cortes.filter(c => c.componentes.some(comp => comp.registros > 0));
  if (!conNota.length) return { promedio: 0, cortesConNota: 0 };
  const pesoTotal = conNota.reduce((sum, c) => sum + c.peso, 0);
  const promedio = conNota.reduce((sum, c) => sum + c.nota * c.peso, 0) / pesoTotal;
  return { promedio: redondear(acotar(promedio)), cortesConNota: conNota.length };
}

/**
 * Nota mínima que el estudiante necesita en el corte restante para aprobar,
 * asumiendo que los otros cortes ya están fijos. Devuelve null si ya no es
 * alcanzable o si ya aprobó con lo acumulado.
 */
/**
 * Los cortes se capturan en orden: el 2 se habilita cuando el 1 está completo
 * —sus tres componentes con al menos una nota— y el 3 cuando lo está el 2.
 *
 * La regla vive aquí y no en las rutas ni en los clientes: es una decisión
 * académica (una nota del corte 2 antes de cerrar el 1 casi siempre es un
 * corte mal elegido en el formulario), y en el dominio queda fijada por
 * pruebas. Aplica a la captura una a una; la importación masiva queda exenta
 * a propósito — una planilla revisada puede traer el semestre entero.
 */
export function corteDisponible(
  notas: NotaComponente[],
  corte: CorteNumero
): { disponible: boolean; motivo: string | null } {
  if (corte === 1) return { disponible: true, motivo: null };

  const anterior = (corte - 1) as CorteNumero;
  const resumen = calcularCorte(anterior, notas);
  if (resumen.completo) return { disponible: true, motivo: null };

  const faltan = resumen.componentes
    .filter(c => c.registros === 0)
    .map(c => c.tipo.toLowerCase());
  return {
    disponible: false,
    motivo:
      `El corte ${corte} se habilita al completar el corte ${anterior}: ` +
      `falta${faltan.length === 1 ? '' : 'n'} ${faltan.join(', ')}.`,
  };
}

/** Lo que le falta a un estudiante mirando solo sus cortes agregados. */
export type NecesidadRestante = {
  /** Cortes aún sin calificar. */
  cortesRestantes: number;
  /**
   * Promedio que necesita en los cortes restantes para llegar a 3.0.
   * 0 = ya lo asegura con lo acumulado; null = no le alcanza ni con 5.0
   * en todo lo que falta, o ya no quedan cortes (mirar `aprobado`).
   */
  requerido: number | null;
  /** Si con lo que hay (asegurado o cerrado) el 3.0 está conseguido. */
  aprobado: boolean;
};

/**
 * Nota media necesaria en los cortes restantes, a partir de los cortes ya
 * agregados `[C1, C2, C3]`.
 *
 * A diferencia de `notaNecesariaParaAprobar`, no recibe las notas sueltas:
 * trabaja sobre el agregado que expone `computeAcademicRecords()`, que es lo
 * que tienen a mano el asistente y el puente de ML. Usa la misma aproximación
 * que ese puente: **un corte en 0 cuenta como sin calificar**. Un 0.0 real es
 * indistinguible en el agregado, y tratarlo como pendiente es el lado seguro:
 * pide más nota de la necesaria, nunca menos.
 */
export function notaNecesariaEnRestantes(cortes: number[]): NecesidadRestante {
  let acumulado = 0;
  let pesoRestante = 0;
  let cortesRestantes = 0;

  for (const corte of [1, 2, 3] as CorteNumero[]) {
    const nota = cortes[corte - 1] ?? 0;
    if (nota > 0) acumulado += nota * RUBRICA.CORTES[corte];
    else {
      pesoRestante += RUBRICA.CORTES[corte];
      cortesRestantes += 1;
    }
  }

  if (cortesRestantes === 0) {
    return { cortesRestantes: 0, requerido: null, aprobado: acumulado >= RUBRICA.NOTA_APROBACION };
  }

  const requerida = (RUBRICA.NOTA_APROBACION - acumulado) / pesoRestante;
  if (requerida <= RUBRICA.NOTA_MINIMA) return { cortesRestantes, requerido: 0, aprobado: true };
  if (requerida > RUBRICA.NOTA_MAXIMA) return { cortesRestantes, requerido: null, aprobado: false };
  return { cortesRestantes, requerido: redondear(requerida), aprobado: false };
}

export function notaNecesariaParaAprobar(
  notas: NotaComponente[],
  corteObjetivo: CorteNumero
): number | null {
  const cortes = ([1, 2, 3] as CorteNumero[]).map(c => calcularCorte(c, notas));
  const acumuladoOtros = cortes
    .filter(c => c.corte !== corteObjetivo)
    .reduce((sum, c) => sum + c.aporteFinal, 0);
  const pesoObjetivo = RUBRICA.CORTES[corteObjetivo];
  const requerida = (RUBRICA.NOTA_APROBACION - acumuladoOtros) / pesoObjetivo;
  if (requerida <= RUBRICA.NOTA_MINIMA) return 0;
  if (requerida > RUBRICA.NOTA_MAXIMA) return null;
  return redondear(requerida);
}

/** Cifras de cabecera del consolidado de un grupo. */
export type ResumenDelGrupo = {
  estudiantes: number;
  /** Estudiantes con al menos una nota registrada. */
  conNotas: number;
  /** Promedio de la nota final entre quienes tienen notas; `null` si nadie. */
  promedio: number | null;
  aprobados: number;
  /** Solo entre quienes tienen notas: sin ninguna, nadie ha reprobado aún. */
  reprobados: number;
  completos: number;
};

function tieneNotas(resumen: ResumenNotaFinal): boolean {
  return resumen.cortes.some(c => c.componentes.some(comp => comp.registros > 0));
}

/**
 * Lo que la cabecera de Notas enseña sobre el grupo. Vive aquí porque los dos
 * clientes lo calculaban cada uno a su manera —el escritorio contaba como
 * reprobado a quien aún no tenía notas y promediaba sus ceros; el móvil no— y
 * la misma materia daba dos promedios distintos según la pantalla.
 */
export function resumirGrupo(resumenes: readonly ResumenNotaFinal[]): ResumenDelGrupo {
  const calificados = resumenes.filter(tieneNotas);
  const promedio = calificados.length
    ? redondear(calificados.reduce((suma, r) => suma + r.notaFinal, 0) / calificados.length)
    : null;
  return {
    estudiantes: resumenes.length,
    conNotas: calificados.length,
    promedio,
    aprobados: calificados.filter(r => r.aprobado).length,
    reprobados: calificados.filter(r => !r.aprobado).length,
    completos: resumenes.filter(r => r.completo).length,
  };
}
