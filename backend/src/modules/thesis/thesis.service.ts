import { ThesisFormatModel } from '../../models/thesis-format.model.js';

/** Acceso a datos del repositorio de formatos de trabajo de grado. */

export function crearFormato(datos: Record<string, unknown>) {
  return ThesisFormatModel.create(datos);
}

/** Catálogo de formatos vivos según el filtro, con tope de 200. */
export function listarFormatos(filtro: Record<string, unknown>) {
  return ThesisFormatModel.find(filtro).sort({ etapa: 1, nombre: 1 }).limit(200).lean();
}

export function buscarFormato(id: string) {
  return ThesisFormatModel.findOne({ _id: id, deletedAt: null }).lean();
}

export function actualizarFormato(id: string, cambios: Record<string, unknown>) {
  return ThesisFormatModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: cambios },
    { new: true },
  );
}

/** Baja lógica de un formato. */
export function darDeBajaFormato(id: string) {
  return ThesisFormatModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true },
  );
}
