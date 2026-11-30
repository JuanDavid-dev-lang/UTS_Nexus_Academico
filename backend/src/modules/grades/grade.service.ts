import { GradeModel } from '../../models/grade.model.js';
import { StudentModel } from '../../models/student.model.js';
import { SubjectModel } from '../../models/subject.model.js';
import { EnrollmentModel } from '../../models/enrollment.model.js';

/**
 * Acceso a datos de notas. La ruta decide el alcance (docente, programa,
 * estudiante) y entrega los filtros ya acotados: aquí solo se consulta y se
 * escribe.
 */

/** Una página de notas y el total que casa con el filtro. */
export async function listarNotas(
  filtro: Record<string, unknown>,
  { skip, limit }: { skip: number; limit: number },
) {
  return Promise.all([
    GradeModel.find(filtro).sort({ studentId: 1, corte: 1 }).skip(skip).limit(limit).lean(),
    GradeModel.countDocuments(filtro),
  ]);
}

/**
 * Notas del consolidado. Con la matrícula de un grupo, el acotado va en la
 * consulta y no después en memoria.
 */
export function notasParaConsolidado(filtro: Record<string, unknown>, matriculaDelGrupo: string[] | null) {
  return GradeModel.find(
    matriculaDelGrupo ? { $and: [filtro, { studentId: { $in: matriculaDelGrupo } }] } : filtro,
  ).lean();
}

/** Código y nombre de los estudiantes pedidos. */
export function identidadDeEstudiantes(ids: string[]) {
  return StudentModel.find({ _id: { $in: ids } })
    .select('code fullName')
    .lean();
}

/** Matrículas vivas que entran en el cálculo de lo pendiente. */
export function matriculasParaPendientes(filtro: Record<string, unknown>) {
  return EnrollmentModel.find(filtro).select('studentId subjectId').lean();
}

/** Notas ya puestas y nombre de las materias, en paralelo. */
export function notasYMateriasParaPendientes(notasFiltro: Record<string, unknown>, subjectIds: string[]) {
  return Promise.all([
    GradeModel.find(notasFiltro).select('studentId subjectId corte componentType').lean(),
    SubjectModel.find({ _id: { $in: subjectIds } }).select('name code').lean(),
  ]);
}

interface DatosDeMatricula {
  studentId: string;
  subjectId: string;
  period: string;
  groupId?: string | undefined;
}

/**
 * ¿El estudiante está formalmente matriculado en esta materia concreta? Si no
 * hay matrícula, se acepta la lista `studentIds` legada de la materia.
 */
export async function estaMatriculadoEnMateria(datos: DatosDeMatricula): Promise<boolean> {
  const matriculado = await EnrollmentModel.exists({
    studentId: datos.studentId,
    subjectId: datos.subjectId,
    period: datos.period,
    ...(datos.groupId ? { groupId: datos.groupId } : {}),
    deletedAt: null,
    enrollmentStatus: 'ACTIVE',
  });
  if (matriculado) return true;
  const legacySubject = await SubjectModel.exists({
    _id: datos.subjectId,
    studentIds: datos.studentId,
    deletedAt: null,
  });
  return Boolean(legacySubject);
}

/** Clave natural de una nota atómica. */
export interface ClaveDeNota {
  studentId: string;
  subjectId: string;
  period: string;
  corte: number;
  componentType: string;
  label: string;
}

/** La nota viva con esa clave, si existe. */
export function buscarNotaViva(clave: ClaveDeNota) {
  return GradeModel.findOne({ ...clave, deletedAt: null }).lean();
}

/** Notas vivas del estudiante en la materia y periodo (para la puerta de cortes). */
export function notasPreviasDelEstudiante(studentId: string, subjectId: string, period: string) {
  return GradeModel.find({ studentId, subjectId, period, deletedAt: null }).lean();
}

/**
 * Upsert idempotente por clave natural. Revive una nota borrada con la misma
 * clave: `buscarNotaViva` solo mira las vivas, así que el upsert tiene que
 * revivirla. Sin esto devolvía 201 y la nota seguía borrada, que es lo que ve
 * una escritura diferida que llega después de un DELETE.
 */
export function guardarNota(clave: ClaveDeNota, datos: Record<string, unknown>) {
  return GradeModel.findOneAndUpdate(
    clave,
    { $set: { ...datos, deletedAt: null, status: 'ACTIVE' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export function buscarNotaPorId(id: string) {
  return GradeModel.findById(id).lean();
}

export function actualizarNota(id: string, cambios: Record<string, unknown>) {
  return GradeModel.findOneAndUpdate({ _id: id, deletedAt: null }, { $set: cambios }, { new: true });
}

/** Baja lógica de una nota. */
export function darDeBajaNota(id: string) {
  return GradeModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true }
  );
}
