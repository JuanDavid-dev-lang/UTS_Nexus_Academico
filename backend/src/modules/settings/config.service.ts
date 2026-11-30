import { ConfigModel } from '../../models/config.model.js';

/** Acceso a datos de `config.routes.ts`. */

export const listarConfiguraciones = () => ConfigModel.find({ deletedAt: null }).lean();

export const buscarConfiguracion = (key: string) => ConfigModel.findOne({ key }).lean();

/** Crea o reescribe la fila de una clave y la deja viva. */
export const guardarConfiguracion = (key: string, value: unknown) =>
  ConfigModel.findOneAndUpdate(
    { key },
    { $set: { key, value, deletedAt: null } },
    { upsert: true, new: true },
  );
