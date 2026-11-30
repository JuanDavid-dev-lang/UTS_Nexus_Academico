import { NotificationModel } from '../../models/notification.model.js';
import { DeviceModel } from '../../models/device.model.js';
import { NotificationPreferenceModel } from '../../models/notification-preference.model.js';

/**
 * Acceso a datos de la bandeja, las preferencias y los dispositivos. Quien
 * llama pasa siempre el dueño ya resuelto: las notificaciones son de quien
 * las recibe, en todos los roles.
 */

export function listarNotificaciones(filtro: Record<string, unknown>, limite: number) {
  return NotificationModel.find(filtro).sort({ createdAt: -1 }).limit(limite).lean();
}

export function guardarPreferencias(userId: string, cambios: Record<string, unknown>) {
  return NotificationPreferenceModel.findOneAndUpdate(
    { userId },
    { $set: cambios, $setOnInsert: { userId } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
}

export function registrarDispositivo(
  userId: string,
  datos: {
    token: string;
    platform: string;
    deviceName: string;
    appVersion: string;
    localClassReminders: boolean;
  },
) {
  // El token cambia de dueño si reaparece bajo otra cuenta: en un teléfono
  // compartido, el docente nuevo no puede heredar las alertas del anterior.
  return DeviceModel.findOneAndUpdate(
    { token: datos.token },
    {
      $set: {
        userId,
        platform: datos.platform,
        deviceName: datos.deviceName,
        appVersion: datos.appVersion,
        localClassReminders: datos.localClassReminders,
        lastSeenAt: new Date(),
        deletedAt: null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

export async function darDeBajaDispositivo(token: string, userId: string): Promise<void> {
  // Solo el dueño puede darlo de baja: si no, cerrar sesión en un teléfono
  // permitiría desactivar el de otra persona conociendo su token.
  await DeviceModel.deleteOne({ token, userId });
}

export async function marcarTodasLeidas(filtro: Record<string, unknown>): Promise<number> {
  const resultado = await NotificationModel.updateMany(filtro, { $set: { readAt: new Date() } });
  return resultado.modifiedCount ?? 0;
}

export function marcarLeida(filtro: Record<string, unknown>) {
  return NotificationModel.findOneAndUpdate(filtro, { $set: { readAt: new Date() } }, { new: true });
}

/**
 * Baja lógica: la clave de dedupe sigue ocupada, así que el escáner no
 * vuelve a crear de inmediato lo que el docente acaba de descartar.
 */
export function descartarNotificacion(filtro: Record<string, unknown>) {
  return NotificationModel.findOneAndUpdate(
    filtro,
    { $set: { deletedAt: new Date(), readAt: new Date() } },
    { new: true },
  );
}
