import { ProfessorModel } from '../../models/professor.model.js';
import { UserModel } from '../../models/user.model.js';

/**
 * Acceso a datos de `professor.routes.ts`. Los filtros de alcance los arma la
 * ruta, que es quien conoce `req.alcance`; aquí solo se ejecutan.
 */

export const buscarFichaPropia = (userId: string | undefined) =>
  ProfessorModel.findOne({ userId, deletedAt: null })
    // La institución va poblada: el perfil muestra a qué universidad
    // pertenece, y el docente no la edita (`PATCH /me` no la acepta).
    .populate('institutionId', 'institutionId nombre sigla activa')
    .lean();

export const actualizarFichaPropia = (userId: string | undefined, cambios: Record<string, unknown>) =>
  ProfessorModel.findOneAndUpdate({ userId, deletedAt: null }, { $set: cambios }, { new: true });

export const actualizarCuenta = (userId: string | undefined, cambios: Record<string, unknown>) =>
  UserModel.updateOne({ _id: userId }, { $set: cambios });

/** Ids de las cuentas cuyo correo o nombre casan con el patrón. */
export const buscarCuentasPorPatron = (patron: RegExp) =>
  UserModel.find({ $or: [{ email: patron }, { fullName: patron }] })
    .select('_id')
    .limit(200)
    .lean();

/** Página de fichas más su total, en paralelo: son dos consultas independientes. */
export const listarFichas = (filtro: Record<string, unknown>, skip: number, limit: number) =>
  Promise.all([
    ProfessorModel.find(filtro)
      .populate('userId', 'fullName email')
      .sort({ apellidos: 1, nombres: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProfessorModel.countDocuments(filtro),
  ]);

export const buscarFicha = (id: string) => ProfessorModel.findOne({ _id: id, deletedAt: null }).lean();

export const actualizarFicha = (id: string, cambios: Record<string, unknown>) =>
  ProfessorModel.findOneAndUpdate({ _id: id, deletedAt: null }, { $set: cambios }, { new: true });
