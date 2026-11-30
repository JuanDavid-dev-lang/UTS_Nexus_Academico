import { StudentModel } from '../../models/student.model.js';
import { SubjectModel } from '../../models/subject.model.js';
import { RiskFeedbackModel } from '../../models/risk-feedback.model.js';
import {
  computeAcademicRecords,
  type AcademicFilter,
  type AcademicRecord,
} from '../../shared/academic.service.js';
import { registrosAcademicosCacheados } from '../../shared/academic-cache.js';
import { soloDelPeriodoMasReciente } from '../../domains/periods/period-current.js';
import { periodoActual } from '../periods/period.service.js';

/**
 * Registros académicos de UN semestre para el panel y el listado de riesgo.
 *
 * Antes las dos rutas agregaban todos los semestres de la historia en cada
 * carga —para ADMIN, la base entera— y `/risks` descartaba en memoria lo que
 * no fuera el último. Ahora la agregación se acota en Mongo:
 *
 * - con `period` explícito, ese;
 * - si no, el vigente (la misma regla que `GET /periods/current`);
 * - si el vigente aún no tiene datos, el más reciente que sí tenga, que es lo
 *   que `/risks` ya mostraba. Así una pantalla nunca abre en ceros por estar
 *   entre semestres.
 */
export async function registrosDelPeriodo(
  filter: AcademicFilter,
  period?: string,
): Promise<readonly AcademicRecord[]> {
  // Por la caché de 30 s (`shared/academic-cache.ts`): el panel se pide en
  // cada apertura y en cada `sync:update` de cada docente conectado. El
  // resultado es compartido: no se muta, se copia.
  if (period) return registrosAcademicosCacheados({ ...filter, period });
  const vigente = (await periodoActual()).period;
  const delVigente = await registrosAcademicosCacheados({ ...filter, period: vigente });
  if (delVigente.length > 0) return delVigente;
  return soloDelPeriodoMasReciente(await registrosAcademicosCacheados(filter));
}

/** Totales globales de estudiantes y materias vivos (solo para quien no tiene un alcance acotado). */
export async function totalesGlobales(): Promise<{ totalStudents: number; totalSubjects: number }> {
  const [totalStudents, totalSubjects] = await Promise.all([
    StudentModel.countDocuments({ deletedAt: null }),
    SubjectModel.countDocuments({ deletedAt: null }),
  ]);
  return { totalStudents, totalSubjects };
}

type NivelDeRiesgo = 'BAJO' | 'MEDIO' | 'ALTO';

/** Nivel de riesgo actual del estudiante en la materia, según el motor canónico. */
async function nivelActualDe(
  studentId: string,
  subjectId: string,
  period: string,
  teacherId?: string,
): Promise<NivelDeRiesgo> {
  const filter: AcademicFilter = { studentId, period };
  if (teacherId) filter.teacherId = teacherId;
  const records = await computeAcademicRecords(filter);
  const record = records.find(r => String(r.subjectId) === subjectId);
  const nivel = record?.riesgo.nivel;
  return nivel === 'ALTO' || nivel === 'MEDIO' ? nivel : 'BAJO';
}

function progresoEntre(desde: string, hasta: string): 'MEJORA' | 'IGUAL' | 'EMPEORA' {
  const peso: Record<string, number> = { BAJO: 0, MEDIO: 1, ALTO: 2 };
  const delta = (peso[hasta] ?? 0) - (peso[desde] ?? 0);
  return delta < 0 ? 'MEJORA' : delta > 0 ? 'EMPEORA' : 'IGUAL';
}

/**
 * Dueño de un caso que abre alguien que no es su docente (coordinación,
 * ADMIN): el docente de la materia. Sin esto el caso nacía sin `teacherId` y
 * los recordatorios de seguimiento no le llegaban a nadie.
 */
async function docenteDeLaMateria(subjectId: string): Promise<Record<string, unknown>> {
  const materia = await SubjectModel.findById(subjectId).select('professorId').lean();
  return materia?.professorId ? { teacherId: materia.professorId } : {};
}

/** Anota la intervención sobre un caso de riesgo (upsert por estudiante, materia y periodo). */
export async function anotarIntervencion(datos: {
  studentId: string;
  subjectId: string;
  period: string;
  estado: string;
  nota: string;
  actorId?: string;
  esDocente: boolean;
}) {
  return RiskFeedbackModel.findOneAndUpdate(
    { studentId: datos.studentId, subjectId: datos.subjectId, period: datos.period },
    {
      $set: {
        interventionStatus: datos.estado,
        interventionNote: datos.nota,
        interventionAt: new Date(),
        interventionBy: datos.actorId,
        // El caso es del docente de la materia: si anota coordinación, queda
        // en `interventionBy` y el caso no cambia de dueño.
        ...(datos.esDocente ? { teacherId: datos.actorId } : {}),
      },
      // Solo al crear: si el caso ya existe porque el modelo lo registró, su
      // predicción original no debe reescribirse con un valor de relleno.
      $setOnInsert: {
        predictedLevel: 'MEDIUM',
        ...(datos.esDocente ? {} : await docenteDeLaMateria(datos.subjectId)),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

/**
 * Episodios de seguimiento de un caso, más lo que el cliente necesita para
 * decidir: si alguno terminó NEGADO, el nivel actual y el progreso del
 * episodio abierto respecto a su apertura.
 */
export async function seguimientosDelCaso(
  datos: { studentId: string; subjectId: string; period: string },
  docenteId?: string,
) {
  const caso = await RiskFeedbackModel.findOne({
    studentId: datos.studentId,
    subjectId: datos.subjectId,
    period: datos.period,
  }).lean();

  const episodios = [...(caso?.seguimientos ?? [])].reverse();
  const nivelActual = await nivelActualDe(datos.studentId, datos.subjectId, datos.period, docenteId);
  const abierto = episodios.find(e => e.estado === 'EN_CURSO');
  return {
    items: episodios,
    huboNegado: episodios.some(e => e.estado === 'NEGADO'),
    nivelActual,
    // El progreso del episodio abierto: cómo está hoy frente a cómo estaba
    // cuando el docente decidió intervenir. Lo calcula el servidor.
    progreso: abierto ? progresoEntre(String(abierto.nivelAlCrear), nivelActual) : null,
  };
}

/** ¿Hay ya un episodio abierto para este caso? Solo se permite uno a la vez. */
export async function haySeguimientoEnCurso(datos: { studentId: string; subjectId: string; period: string }): Promise<boolean> {
  const previo = await RiskFeedbackModel.findOne({
    studentId: datos.studentId,
    subjectId: datos.subjectId,
    period: datos.period,
    'seguimientos.estado': 'EN_CURSO',
  }).lean();
  return Boolean(previo);
}

/** Abre un episodio de seguimiento midiendo el nivel de riesgo actual. */
export async function abrirSeguimiento(datos: {
  studentId: string;
  subjectId: string;
  period: string;
  accion: string;
  nota: string;
  actorId?: string;
  esDocente: boolean;
}) {
  const nivelAlCrear = await nivelActualDe(
    datos.studentId,
    datos.subjectId,
    datos.period,
    datos.esDocente ? datos.actorId : undefined,
  );

  return RiskFeedbackModel.findOneAndUpdate(
    { studentId: datos.studentId, subjectId: datos.subjectId, period: datos.period },
    {
      $push: {
        seguimientos: {
          accion: datos.accion,
          nota: datos.nota,
          estado: 'EN_CURSO',
          nivelAlCrear,
          creadoPor: datos.actorId,
          creadoEn: new Date(),
        },
      },
      // El caso es del docente de la materia: si abre el episodio
      // coordinación, queda en `creadoPor` y los recordatorios siguen
      // llegándole al docente.
      ...(datos.esDocente ? { $set: { teacherId: datos.actorId } } : {}),
      // Solo al crear el caso: si ya existía por el modelo, su predicción no
      // se pisa con un valor de relleno.
      $setOnInsert: {
        predictedLevel: 'MEDIUM',
        ...(datos.esDocente ? {} : await docenteDeLaMateria(datos.subjectId)),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

/** Caso de riesgo que contiene el episodio de seguimiento dado (documento completo, para poder guardarlo). */
export async function buscarCasoPorSeguimiento(seguimientoId: string) {
  return RiskFeedbackModel.findOne({ 'seguimientos._id': seguimientoId });
}

type CasoDeRiesgo = NonNullable<Awaited<ReturnType<typeof buscarCasoPorSeguimiento>>>;

/**
 * Cierra un episodio con su resultado. El nivel al cierre lo mide el servidor
 * y con él queda dicho si el riesgo mejoró, siguió igual o empeoró.
 */
export async function cerrarSeguimiento(
  caso: CasoDeRiesgo,
  seguimientoId: string,
  datos: { resultado: 'BIEN' | 'NEGADO'; nota: string },
  docenteId?: string,
): Promise<
  | { estado: 'no-encontrado' }
  | { estado: 'ya-cerrado' }
  | { estado: 'cerrado'; episodio: unknown; progreso: ReturnType<typeof progresoEntre> }
> {
  const episodio = (caso.seguimientos as unknown as { id(id: string): Record<string, unknown> | null }).id(
    seguimientoId,
  );
  if (!episodio) return { estado: 'no-encontrado' };
  if (episodio.estado !== 'EN_CURSO') return { estado: 'ya-cerrado' };

  const nivelAlCerrar = await nivelActualDe(
    String(caso.studentId),
    String(caso.subjectId),
    String(caso.period),
    docenteId,
  );

  episodio.estado = datos.resultado;
  episodio.notaCierre = datos.nota;
  episodio.nivelAlCerrar = nivelAlCerrar;
  episodio.cerradoEn = new Date();
  await caso.save();

  return { estado: 'cerrado', episodio, progreso: progresoEntre(String(episodio.nivelAlCrear), nivelAlCerrar) };
}

/**
 * Seguimiento ya anotado sobre cada caso de la lista de riesgo. Va en la misma
 * respuesta para que la lista distinga "aún no lo he mirado" de "llevo un mes
 * detrás".
 */
export async function seguimientosAnotados(studentIds: string[]) {
  return RiskFeedbackModel.find({
    deletedAt: null,
    studentId: { $in: studentIds },
  })
    .select('studentId subjectId interventionStatus interventionNote interventionAt')
    .lean();
}
