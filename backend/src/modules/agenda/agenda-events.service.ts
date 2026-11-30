import { CalendarEventModel } from '../../models/calendar-event.model.js';

/** Acceso a datos de los eventos de agenda. El alcance lo decide la ruta. */

export function listarEventos(filtro: Record<string, unknown>) {
  return CalendarEventModel.find(filtro).sort({ startAt: 1 }).limit(500).lean();
}

export function crearEvento(datos: Record<string, unknown>) {
  return CalendarEventModel.create(datos);
}

export function actualizarEvento(filtro: Record<string, unknown>, cambios: Record<string, unknown>) {
  return CalendarEventModel.findOneAndUpdate(filtro, { $set: cambios }, { new: true });
}

/**
 * Baja lógica, como el resto del sistema: un parcial borrado por error se
 * recupera, y las notificaciones ya enviadas siguen apuntando a algo.
 */
export function eliminarEvento(filtro: Record<string, unknown>, actorId: string) {
  return CalendarEventModel.findOneAndUpdate(
    filtro,
    { $set: { deletedAt: new Date(), updatedBy: actorId } },
    { new: true },
  );
}
