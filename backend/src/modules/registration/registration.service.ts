import { UserModel } from '../../models/user.model.js';
import { ProfessorModel } from '../../models/professor.model.js';
import { ConfigModel } from '../../models/config.model.js';
import { SessionModel } from '../../models/session.model.js';

/** Acceso a datos de `registration.routes.ts`. */

type DatosUsuarioNuevo = Parameters<typeof UserModel.create>[0];
type DatosFichaNueva = Parameters<typeof ProfessorModel.create>[0];

/** Clave del interruptor en la colección de configuración. */
export const CLAVE_REGISTRO = 'registro_docentes_abierto';

export async function registroAbierto(): Promise<boolean> {
  const config = await ConfigModel.findOne({ key: CLAVE_REGISTRO }).lean();
  // Cerrado por defecto: si nadie lo ha abierto nunca, no está abierto.
  return config?.value === true;
}

export const guardarInterruptorDeRegistro = (abierto: boolean) =>
  ConfigModel.findOneAndUpdate(
    { key: CLAVE_REGISTRO },
    { $set: { value: abierto } },
    { upsert: true, new: true },
  );

export const existeCuentaConCorreo = (email: string) => UserModel.exists({ email });

export const existeFichaConCedula = (cedula: string) => ProfessorModel.exists({ cedula, deletedAt: null });

export const crearUsuario = (datos: DatosUsuarioNuevo) => UserModel.create(datos);

/**
 * Crea la ficha del docente; si falla, borra la cuenta recién creada para que
 * las dos escrituras vayan juntas o ninguna, y relanza el error.
 */
export const crearFichaOReversar = (datos: DatosFichaNueva, usuarioId: unknown) =>
  ProfessorModel.create(datos).catch(async (err: unknown) => {
    await UserModel.deleteOne({ _id: usuarioId }).catch(() => undefined);
    throw err;
  });

export const contarPendientes = (filtroInstitucion: Record<string, unknown>) =>
  ProfessorModel.countDocuments({ estado: 'PENDIENTE', deletedAt: null, ...filtroInstitucion });

export const listarSolicitudes = (estado: string, filtroInstitucion: Record<string, unknown>) =>
  ProfessorModel.find({ estado, deletedAt: null, ...filtroInstitucion })
    .populate('userId', 'email fullName createdAt')
    // Quien revisa necesita saber de qué institución es la solicitud, y si
    // pidió una que aún no existe (`institucionSolicitada` sin vínculo).
    .populate('institutionId', 'institutionId nombre sigla activa')
    .sort({ createdAt: 1 })
    .limit(300)
    .lean();

export const buscarSolicitud = (id: string) => ProfessorModel.findOne({ _id: id, deletedAt: null }).lean();

export const decidirSolicitud = (
  id: string,
  decision: 'APROBADO' | 'RECHAZADO',
  revisadoPor: string | undefined,
  motivo: string,
) =>
  ProfessorModel.findOneAndUpdate(
    { _id: id },
    {
      $set: {
        estado: decision,
        revisadoPor,
        revisadoEn: new Date(),
        motivoRechazo: decision === 'RECHAZADO' ? motivo : '',
      },
    },
    { new: true },
  );

export const revocarSesionesDeUsuario = (userId: unknown) =>
  SessionModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
