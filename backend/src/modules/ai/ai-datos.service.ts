import { GradeModel } from '../../models/grade.model.js';
import { AttendanceModel } from '../../models/attendance.model.js';
import { StudentModel } from '../../models/student.model.js';
import { PredictionModel } from '../../models/prediction.model.js';

/** Acceso a datos de las rutas del asistente. El alcance lo decide la ruta. */

/** Notas, asistencia y ficha de un estudiante en una materia, en paralelo. */
export async function datosParaPrediccion(studentId: string, subjectId: string) {
  const [grades, attendance, student] = await Promise.all([
    GradeModel.find({ studentId, subjectId, deletedAt: null }).lean(),
    AttendanceModel.find({ studentId, subjectId, deletedAt: null }).lean(),
    StudentModel.findById(studentId).lean(),
  ]);
  return { grades, attendance, student };
}

export function notasDeEstudiante(studentId: string, subjectId: string) {
  return GradeModel.find({ studentId, subjectId, deletedAt: null }).lean();
}

export async function guardarPrediccion(datos: {
  studentId: string;
  subjectId: string;
  teacherId: string;
  riskLevel: string;
  neededToPass: number;
  scenario: unknown;
  rationale: string;
}): Promise<void> {
  await PredictionModel.create(datos);
}

/** Cuenta estudiantes vivos; con `ids` solo los de esa lista (alcance ya resuelto). */
export function contarEstudiantes(ids?: string[]): Promise<number> {
  return StudentModel.countDocuments(ids ? { deletedAt: null, _id: { $in: ids } } : { deletedAt: null });
}
