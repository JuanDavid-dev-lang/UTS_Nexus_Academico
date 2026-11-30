import { SubjectModel } from '../../models/subject.model.js';

/**
 * Acceso a datos de materias. La ruta decide el alcance (docente, programa) y
 * entrega el filtro ya acotado: aquí solo se consulta y se escribe.
 */

/** Una página de materias y el total que casa con el filtro. */
export async function listarMaterias(
  filtro: Record<string, unknown>,
  { skip, limit }: { skip: number; limit: number },
) {
  return Promise.all([
    SubjectModel.find(filtro).sort({ period: -1, code: 1 }).skip(skip).limit(limit).lean(),
    SubjectModel.countDocuments(filtro),
  ]);
}

export function buscarMateria(filtro: Record<string, unknown>) {
  return SubjectModel.findOne(filtro).lean();
}

export function crearMateria(datos: Record<string, unknown>) {
  return SubjectModel.create(datos);
}

export function actualizarMateria(filtro: Record<string, unknown>, cambios: Record<string, unknown>) {
  return SubjectModel.findOneAndUpdate(filtro, { $set: cambios }, { new: true });
}

/** Baja lógica de una materia por id. */
export function darDeBajaMateria(id: string) {
  return SubjectModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true },
  );
}
