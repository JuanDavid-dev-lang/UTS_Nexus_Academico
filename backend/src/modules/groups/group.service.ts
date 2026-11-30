import { GroupModel } from '../../models/group.model.js';
import { SubjectModel } from '../../models/subject.model.js';

/**
 * Acceso a datos de grupos. La ruta decide el alcance (docente, programa) y
 * entrega el filtro ya acotado: aquí solo se consulta y se escribe.
 */

/** Una página de grupos y el total que casa con el filtro. */
export async function listarGrupos(
  filtro: Record<string, unknown>,
  { skip, limit }: { skip: number; limit: number },
) {
  return Promise.all([
    GroupModel.find(filtro).sort({ period: -1, name: 1 }).skip(skip).limit(limit).lean(),
    GroupModel.countDocuments(filtro),
  ]);
}

export function buscarGrupo(filtro: Record<string, unknown>) {
  return GroupModel.findOne(filtro).lean();
}

/** Materia a la que pertenecerá un grupo nuevo (código y docente dueño). */
export function buscarMateriaDeGrupo(subjectId: string) {
  return SubjectModel.findById(subjectId).lean();
}

export function crearGrupo(datos: Record<string, unknown>) {
  return GroupModel.create(datos);
}

/** Materia (solo el código) a la que quedaría atado el grupo al renombrarlo. */
export async function codigoDeMateriaDelGrupo(
  filtroGrupo: Record<string, unknown>,
  subjectIdNuevo: string | undefined,
): Promise<string | null> {
  const actual = await GroupModel.findOne(filtroGrupo).select('subjectId').lean();
  const materia = actual
    ? await SubjectModel.findById(subjectIdNuevo ?? actual.subjectId).select('code').lean()
    : null;
  return materia ? String(materia.code ?? '') : null;
}

export function actualizarGrupo(filtro: Record<string, unknown>, cambios: Record<string, unknown>) {
  return GroupModel.findOneAndUpdate(filtro, { $set: cambios }, { new: true });
}

/** Baja lógica de un grupo dentro del filtro ya acotado. */
export function darDeBajaGrupo(filtro: Record<string, unknown>) {
  return GroupModel.findOneAndUpdate(
    filtro,
    { $set: { deletedAt: new Date(), status: 'DELETED' } },
    { new: true },
  );
}
