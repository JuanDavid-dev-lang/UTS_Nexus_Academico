import { AnnouncementModel } from '../../models/announcement.model.js';
import { ProfessorModel } from '../../models/professor.model.js';

/** Acceso a datos de los avisos. Quién ve qué lo decide la ruta. */

/**
 * Docentes que pueden llegar a leer un aviso.
 *
 * No es `estado: 'APROBADO'`: las fichas anteriores a que existiera ese campo
 * no lo tienen, y `$eq` no encuentra lo que falta. Como el login solo cierra el
 * paso a `PENDIENTE` y `RECHAZADO`, ese es el criterio que de verdad decide, y
 * `$nin` sí incluye a quien no tiene el campo.
 */
const DOCENTES_ACTIVOS = { deletedAt: null, estado: { $nin: ['PENDIENTE', 'RECHAZADO'] } };

/** Filtro sobre las fichas de docente equivalente al alcance de un aviso. */
function docentesEnAlcance(alcance: { sedes: string[]; facultades: string[]; programas: string[] }) {
  const filtro: Record<string, unknown> = { ...DOCENTES_ACTIVOS };
  if (alcance.sedes.length) filtro.sede = { $in: alcance.sedes };
  if (alcance.facultades.length) filtro.facultad = { $in: alcance.facultades };
  if (alcance.programas.length) filtro.programas = { $in: alcance.programas };
  return filtro;
}

/** Sede, facultad y programas de la ficha de un docente, para acotar sus avisos. */
export function fichaDeDocente(userId: string | undefined) {
  return ProfessorModel.findOne({ userId, deletedAt: null }).select('sede facultad programas').lean();
}

/**
 * Cuántos docentes recibirían un aviso con este alcance, y cuántos hay en
 * total. Ver la ruta `/destinatarios` para el porqué.
 */
export async function contarDestinatarios(alcance: {
  sedes: string[];
  facultades: string[];
  programas: string[];
}): Promise<{ alcanzados: number; total: number }> {
  const [alcanzados, total] = await Promise.all([
    ProfessorModel.countDocuments(docentesEnAlcance(alcance)),
    ProfessorModel.countDocuments(DOCENTES_ACTIVOS),
  ]);
  return { alcanzados, total };
}

export async function listarAvisos(filtro: Record<string, unknown>, skip: number, limit: number, userId?: string) {
  const ahora = new Date();
  // `sinLeer` se cuenta contra el filtro completo, no contra la página: el
  // contador de la campana tiene que decir cuántos avisos hay sin leer, no
  // cuántos de los que caben en la primera página.
  const [items, total, sinLeer] = await Promise.all([
    AnnouncementModel.find(filtro)
      .populate('autorId', 'fullName')
      .sort({ fijado: -1, publicadoEn: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AnnouncementModel.countDocuments(filtro),
    // Un programado no cuenta como «sin leer»: todavía no lo puede leer nadie.
    AnnouncementModel.countDocuments({
      ...filtro,
      publicadoEn: { $lte: ahora },
      leidoPor: { $ne: userId },
    }),
  ]);
  return { items, total, sinLeer };
}

export function crearAviso(datos: Record<string, unknown>) {
  return AnnouncementModel.create(datos);
}

export function buscarAviso(id: string) {
  return AnnouncementModel.findOne({ _id: id, deletedAt: null }).lean();
}

export function actualizarAviso(id: string, cambios: Record<string, unknown>) {
  return AnnouncementModel.findOneAndUpdate({ _id: id, deletedAt: null }, { $set: cambios }, { new: true }).populate(
    'autorId',
    'fullName',
  );
}

/**
 * Pone la marca `notificadoEn` con la condición `notificadoEn: null`: si el
 * programador de tareas lo recogió a la vez, solo uno de los dos la consigue.
 */
export async function reclamarReparto(id: string): Promise<boolean> {
  const resultado = await AnnouncementModel.updateOne({ _id: id, notificadoEn: null }, { $set: { notificadoEn: new Date() } });
  return resultado.modifiedCount > 0;
}

export function marcarAvisoLeido(id: string, userId: string | undefined) {
  return AnnouncementModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    // $addToSet y no $push: abrir el aviso dos veces no cuenta como dos.
    { $addToSet: { leidoPor: userId } },
    { new: true },
  );
}

export function eliminarAviso(id: string) {
  return AnnouncementModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true },
  );
}
