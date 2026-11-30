import { Types } from 'mongoose';
import { ScheduleModel } from '../../models/schedule.model.js';
import { SubjectModel } from '../../models/subject.model.js';
import { GroupModel } from '../../models/group.model.js';

/** Acceso a datos del horario. Las decisiones de alcance las toma la ruta. */

export type SesionImportada = {
  codigo: string;
  nombre: string;
  grupo: string;
  dia: number;
  horaInicio: string;
  horaFin: string;
  aula: string;
};

/** Minutos entre dos horas de pared, contando el minuto final (07:30-10:29 = 180). */
function minutosDe(inicio: string, fin: string): number {
  const [hi, mi] = inicio.split(':').map(Number);
  const [hf, mf] = fin.split(':').map(Number);
  const minutos = hf * 60 + mf - (hi * 60 + mi) + 1;
  return Math.min(300, Math.max(30, minutos));
}

export async function listarFranjas(filtro: Record<string, unknown>) {
  const items = await ScheduleModel.find(filtro).sort({ order: 1, dayOfWeek: 1, startTime: 1 }).limit(200).lean();

  // El nombre de la materia viaja con la franja: la pantalla de horario
  // mostraba el ObjectId recortado porque no tenía con qué resolverlo.
  const subjectIds = [...new Set(items.map(item => String(item.subjectId)).filter(Boolean))];
  const materias = subjectIds.length
    ? await SubjectModel.find({ _id: { $in: subjectIds } }).select('name code period').lean()
    : [];
  const porId = new Map(materias.map(materia => [String(materia._id), materia]));

  return items.map(item => {
    const materia = porId.get(String(item.subjectId));
    return {
      ...item,
      subjectName: String(materia?.name ?? ''),
      subjectCode: String(materia?.code ?? ''),
      period: String(materia?.period ?? ''),
    };
  });
}

export function crearFranja(datos: Record<string, unknown>) {
  return ScheduleModel.create(datos);
}

export function actualizarFranja(filtro: Record<string, unknown>, cambios: Record<string, unknown>) {
  return ScheduleModel.findOneAndUpdate(filtro, { $set: cambios }, { new: true });
}

/**
 * Baja lógica: el índice único es sobre (materia, día, hora, docente), y
 * borrar de verdad impediría distinguir "nunca existió" de "se canceló".
 */
export function cancelarFranja(filtro: Record<string, unknown>) {
  return ScheduleModel.findOneAndUpdate(
    filtro,
    { $set: { deletedAt: new Date(), status: 'CANCELLED' } },
    { new: true },
  );
}

export async function reordenarFranjas(
  filtroBase: Record<string, unknown>,
  items: { id: string; order: number }[],
): Promise<void> {
  await Promise.all(
    items.map(item =>
      ScheduleModel.findOneAndUpdate({ ...filtroBase, _id: item.id }, { $set: { order: item.order } }, { new: true }),
    ),
  );
}

/**
 * Cruce con lo que el docente ya tiene: qué materias existen y qué franjas ya
 * están en su horario, para que la revisión diga la verdad («se creará» / «ya
 * existe») en vez de descubrirse al confirmar.
 */
export async function cruzarImportacion(params: {
  codigos: string[];
  period: string;
  professorId?: string;
  teacherId: string;
}): Promise<{ codigosExistentes: Set<string>; franjasExistentes: Set<string> }> {
  const filtroMaterias: Record<string, unknown> = {
    code: { $in: params.codigos },
    period: params.period,
    deletedAt: null,
  };
  if (params.professorId) filtroMaterias.professorId = params.professorId;
  const materias = await SubjectModel.find(filtroMaterias).select('code').lean();
  const codigosExistentes = new Set(materias.map(m => m.code));

  const franjas = await ScheduleModel.find({
    teacherId: params.teacherId,
    deletedAt: null,
  })
    .select('dayOfWeek startTime subjectId')
    .lean();
  const franjasExistentes = new Set(franjas.map(f => `${f.dayOfWeek}:${f.startTime}`));
  return { codigosExistentes, franjasExistentes };
}

/**
 * Escribe lo revisado: crea la materia si falta (con su grupo del reporte) y
 * la franja del horario. Idempotente sobre la clave única de la franja
 * (materia, día, hora, docente): confirmar dos veces no duplica clases.
 */
export async function confirmarImportacion(
  teacherId: string,
  period: string,
  sesiones: SesionImportada[],
): Promise<{
  materiasCreadas: number;
  franjasCreadas: number;
  franjasActualizadas: number;
  nuevas: string[];
  idPorCodigo: Map<string, unknown>;
}> {
  /**
   * Cuatro consultas, no trescientas.
   *
   * Esto era un `for` sobre las sesiones —hasta 60— con un `findOne` de
   * materia, un `create` condicional de materia, otro de grupo, un `exists`
   * de franja y un `findOneAndUpdate`, todos **encadenados**: cada uno
   * esperaba al anterior. Contra Atlas, con unos 30 ms de ida y vuelta, son
   * cerca de nueve segundos con la petición colgada sobre una ventana que el
   * docente ya cerró.
   *
   * Es el mismo problema que `/enrollments/bulk` ya había resuelto —«un grupo
   * de 40 eran 80 viajes en serie»— y que aquí se había quedado sin arreglar.
   *
   * Van en dos fases porque la segunda depende de la primera: una franja
   * necesita el `_id` de su materia, y para las que se acaban de crear ese id
   * no existía antes del `bulkWrite`.
   */
  const codigos = [...new Set(sesiones.map(sesion => sesion.codigo))];
  /**
   * `bulkWrite` **no castea los ids**, a diferencia de `find()`.
   *
   * Con `teacherId` en texto, el filtro no casa con el ObjectId guardado: el
   * upsert no encuentra nada y **crea un duplicado** en vez de actualizar. No
   * da error; deja dos materias iguales y un horario con las clases
   * repetidas. Aquí lo cazó el tipado, pero solo porque el esquema declara el
   * campo — es la trampa documentada en CLAUDE.md.
   */
  const docenteId = new Types.ObjectId(teacherId);

  // ── Fase 1: materias ────────────────────────────────────────────────────
  const materiasPrevias = await SubjectModel.find({
    code: { $in: codigos },
    period,
    professorId: teacherId,
    deletedAt: null,
  })
    .select('_id code')
    .lean();
  const yaExistian = new Set(materiasPrevias.map(materia => String(materia.code)));

  // Una entrada por código, no por sesión: una materia con tres franjas
  // semanales aparece tres veces en el cuerpo y es una sola materia.
  const nuevas = codigos.filter(codigo => !yaExistian.has(codigo));
  if (nuevas.length > 0) {
    await SubjectModel.bulkWrite(
      nuevas.map(codigo => ({
        updateOne: {
          filter: { code: codigo, period, professorId: docenteId, deletedAt: null },
          update: {
            $setOnInsert: {
              code: codigo,
              name: sesiones.find(sesion => sesion.codigo === codigo)!.nombre,
              period,
              professorId: docenteId,
              credits: 0,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }

  // Se releen para tener el `_id` de las recién creadas: `bulkWrite` no
  // devuelve los documentos, solo el recuento.
  const materias = await SubjectModel.find({
    code: { $in: codigos },
    period,
    professorId: teacherId,
    deletedAt: null,
  })
    .select('_id code')
    .lean();
  const idPorCodigo = new Map(materias.map(materia => [String(materia.code), materia._id]));
  const materiasCreadas = materias.filter(materia => !yaExistian.has(String(materia.code))).length;

  // ── Fase 2: grupos de las materias nuevas ───────────────────────────────
  // El grupo nace con la materia, con el nombre del reporte (A194) o el
  // código si el PDF no lo trajo: sin grupo no se puede matricular.
  if (nuevas.length > 0) {
    await GroupModel.bulkWrite(
      nuevas.map(codigo => {
        const sesion = sesiones.find(s => s.codigo === codigo)!;
        const subjectId = idPorCodigo.get(codigo)!;
        return {
          updateOne: {
            filter: { subjectId, professorId: docenteId, period, deletedAt: null },
            update: {
              $setOnInsert: {
                name: sesion.grupo || sesion.codigo,
                subjectId,
                professorId: docenteId,
                period,
              },
            },
            upsert: true,
          },
        };
      }),
      { ordered: false },
    );
  }

  // ── Fase 3: franjas ─────────────────────────────────────────────────────
  const claves = sesiones.map(sesion => ({
    subjectId: idPorCodigo.get(sesion.codigo)!,
    dayOfWeek: sesion.dia,
    startTime: sesion.horaInicio,
    teacherId: docenteId,
  }));

  const franjasPrevias = await ScheduleModel.find({ $or: claves }).select('subjectId dayOfWeek startTime').lean();
  const claveDeFranja = (subjectId: unknown, dia: number, hora: string) =>
    `${String(subjectId)}|${dia}|${hora}`;
  const existentes = new Set(
    franjasPrevias.map(f => claveDeFranja(f.subjectId, Number(f.dayOfWeek), String(f.startTime))),
  );

  await ScheduleModel.bulkWrite(
    sesiones.map((sesion, i) => ({
      updateOne: {
        filter: claves[i]!,
        update: {
          $set: {
            endTime: sesion.horaFin,
            durationMinutes: minutosDe(sesion.horaInicio, sesion.horaFin),
            classroom: sesion.aula,
            modality: /remot|virtual/i.test(sesion.aula) ? 'VIRTUAL' : 'PRESENTIAL',
            deletedAt: null,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  const franjasCreadas = sesiones.filter(
    (sesion, i) => !existentes.has(claveDeFranja(claves[i]!.subjectId, sesion.dia, sesion.horaInicio)),
  ).length;
  const franjasActualizadas = sesiones.length - franjasCreadas;

  return { materiasCreadas, franjasCreadas, franjasActualizadas, nuevas, idPorCodigo };
}
