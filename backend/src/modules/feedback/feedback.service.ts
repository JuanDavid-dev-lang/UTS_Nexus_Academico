import { FeedbackModel } from '../../models/feedback.model.js';

/** Acceso a datos del buzón de sugerencias. Quién ve qué lo decide la ruta. */

export function crearSugerencia(datos: Record<string, unknown>) {
  return FeedbackModel.create(datos);
}

export async function listarSugerencias(filtro: Record<string, unknown>, skip: number, limit: number) {
  const [items, total] = await Promise.all([
    FeedbackModel.find(filtro)
      .populate('autorId', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FeedbackModel.countDocuments(filtro),
  ]);
  return { items, total };
}

export function buscarSugerencia(id: string) {
  return FeedbackModel.findOne({ _id: id, deletedAt: null }).lean();
}

export function cambiarEstadoSugerencia(id: string, estado: string, revisorId: string | undefined) {
  return FeedbackModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { estado, revisadoPor: revisorId } },
    { new: true },
  );
}

export function eliminarSugerencia(id: string) {
  return FeedbackModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true },
  );
}
