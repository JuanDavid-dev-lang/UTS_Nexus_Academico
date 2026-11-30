import { UserModel } from '../../models/user.model.js';
import { SessionModel } from '../../models/session.model.js';
import { ProfessorModel } from '../../models/professor.model.js';

/**
 * Acceso a datos de `auth.routes.ts`. La ruta valida, decide y responde; aquí
 * solo viven las consultas y escrituras, sin ninguna regla de negocio nueva.
 */

type DatosUsuarioNuevo = Parameters<typeof UserModel.create>[0];
type DatosSesionNueva = Parameters<typeof SessionModel.create>[0];

export const buscarUsuarioPorCorreo = (email: string) => UserModel.findOne({ email });

export const buscarUsuarioActivoPorCorreo = (email: string) =>
  UserModel.findOne({ email, deletedAt: null });

export const buscarUsuarioActivoPorId = (id: string) =>
  UserModel.findOne({ _id: id, deletedAt: null });

export const buscarUsuarioPorId = (id: string) => UserModel.findById(id);

export const crearUsuario = (datos: DatosUsuarioNuevo) => UserModel.create(datos);

export const crearFichaDocente = (datos: { userId: string; employeeCode: string | null; photoUrl: string | null }) =>
  ProfessorModel.create(datos);

export const crearSesion = (datos: DatosSesionNueva) => SessionModel.create(datos);

/** Ficha del docente con su estado de revisión, para decidir si puede entrar. */
export const buscarEstadoDeFicha = (userId: unknown, campos: string) =>
  ProfessorModel.findOne({ userId, deletedAt: null }).select(campos).lean();

export const revocarSesionesPorToken = (userId: unknown, refreshTokenHash: string) =>
  SessionModel.updateMany({ userId, refreshTokenHash, revokedAt: null }, { $set: { revokedAt: new Date() } });

export const revocarSesionesDeUsuario = (userId: unknown) =>
  SessionModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });

export const revocarSesionesPorHash = (refreshTokenHash: string) =>
  SessionModel.updateMany({ refreshTokenHash, revokedAt: null }, { $set: { revokedAt: new Date() } });

export const revocarSesionPorId = (id: unknown) =>
  SessionModel.updateOne({ _id: id }, { $set: { revokedAt: new Date() } });

/** Rotación atómica: la condición y la escritura son una sola operación. */
export const rotarSesion = (filtro: Record<string, unknown>, cambios: Record<string, unknown>) =>
  SessionModel.findOneAndUpdate(filtro, { $set: cambios });

export const buscarSesionViva = (userId: string, refreshTokenHash: string) =>
  SessionModel.findOne({
    userId,
    refreshTokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select('deviceIdHash')
    .lean();

export const existeSesionConTokenPrevio = (userId: string, previousRefreshTokenHash: string) =>
  SessionModel.exists({ userId, previousRefreshTokenHash });

export const marcarAvisoDeUsoVisto = (userId: string, version: number) =>
  UserModel.updateOne(
    { _id: userId, deletedAt: null },
    { $set: { avisoUsoVistoEn: new Date(), avisoUsoVersion: version } },
  );

export const buscarPerfilPropio = (userId: string) =>
  UserModel.findById(userId)
    .select('_id email role fullName studentId tenantId photoUrl lastLoginAt createdAt updatedAt avisoUsoVistoEn avisoUsoVersion')
    .lean();
