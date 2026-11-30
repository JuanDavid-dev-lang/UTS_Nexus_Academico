import { ConfigModel } from '../../models/config.model.js';

/** Acceso a datos de `download.routes.ts`: una sola fila de `configuraciones`. */

/** Fila viva, para leer los enlaces que se enseñan. */
export const buscarFilaVigente = (key: string) => ConfigModel.findOne({ key, deletedAt: null }).lean();

/** Fila tal cual esté, para la auditoría del valor anterior. */
export const buscarFila = (key: string) => ConfigModel.findOne({ key }).lean();

export const guardarFila = (key: string, value: unknown) =>
  ConfigModel.findOneAndUpdate(
    { key },
    { $set: { key, value, deletedAt: null } },
    { upsert: true, new: true },
  );
