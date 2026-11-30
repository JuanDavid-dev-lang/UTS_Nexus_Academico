import { RiskFeedbackModel } from '../../models/risk-feedback.model.js';

/** Registra o actualiza la realimentación del docente sobre una alerta (un caso por estudiante, materia y periodo). */
export async function guardarRealimentacion(
  datos: { studentId: string; subjectId: string; period: string } & Record<string, unknown>,
  docenteId?: string,
) {
  return RiskFeedbackModel.findOneAndUpdate(
    { studentId: datos.studentId, subjectId: datos.subjectId, period: datos.period },
    // El caso es del docente de la materia; coordinación no se lo queda.
    { $set: { ...datos, ...(docenteId ? { teacherId: docenteId } : {}) } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

/** Casos cerrados con desenlace real, los únicos que valen como etiqueta de entrenamiento. */
export async function casosConDesenlace() {
  return RiskFeedbackModel.find({
    actuallyFailed: { $ne: null },
    deletedAt: null,
  }).lean();
}

/** Cuántos casos hay en total y cuántos con desenlace real. */
export async function contarCasos(): Promise<{ total: number; closed: number }> {
  const [total, closed] = await Promise.all([
    RiskFeedbackModel.countDocuments({ deletedAt: null }),
    RiskFeedbackModel.countDocuments({ actuallyFailed: { $ne: null }, deletedAt: null }),
  ]);
  return { total, closed };
}
