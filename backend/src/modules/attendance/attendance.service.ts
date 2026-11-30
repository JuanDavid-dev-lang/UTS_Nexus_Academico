import { Types } from 'mongoose';
import { AttendanceModel } from '../../models/attendance.model.js';
import { ScheduleModel } from '../../models/schedule.model.js';
import { EnrollmentModel } from '../../models/enrollment.model.js';
import { SubjectModel } from '../../models/subject.model.js';
import { GroupModel } from '../../models/group.model.js';
import {
  calcularAsistencia,
  resumirPorEstudiante,
  type ResumenAsistencia,
} from '../../domains/attendance/attendance.service.js';
import { getEnrolledStudentIds } from '../../shared/professor-scope.js';

export type ResumenDeEstudiante = ResumenAsistencia & { studentId: string };

export type ResumenDeAsistencia = {
  items: ResumenDeEstudiante[];
  /** Todo lo filtrado junto: la cifra del grupo (o de la materia). */
  total: ResumenAsistencia;
};

/**
 * Asistencia de cada estudiante bajo un filtro ya acotado por rol y alcance
 * (lo arma la ruta con `filtroDeListado`). Con `grupo`, se limita a su
 * matrícula: `Asistencia.groupId` suele venir vacío en lo anterior, así que el
 * grupo decide *quiénes*, igual que en el consolidado. Solo trae los cuatro
 * campos que el cálculo necesita.
 */
export async function resumenDeAsistencia(
  filtro: Record<string, unknown>,
  grupo?: { subjectId: string; groupId: string; period: string; professorId?: string },
): Promise<ResumenDeAsistencia> {
  const consulta = grupo
    ? { $and: [filtro, { studentId: { $in: await getEnrolledStudentIds(grupo) } }] }
    : filtro;
  const registros = await AttendanceModel.find(consulta)
    .select('studentId present durationMinutes excusa')
    .lean();
  const normalizados = registros.map(r => ({
    studentId: String(r.studentId),
    present: r.present,
    durationMinutes: r.durationMinutes,
    justificada: Boolean(r.excusa),
  }));
  const porEstudiante = resumirPorEstudiante(normalizados);
  return {
    items: [...porEstudiante].map(([studentId, resumen]) => ({ studentId, ...resumen })),
    total: calcularAsistencia(normalizados),
  };
}

/** Página de asistencia bajo un filtro ya acotado por rol y alcance, y su conteo en paralelo. */
export async function listarAsistencia(filtro: Record<string, unknown>, skip: number, limit: number) {
  const [items, total] = await Promise.all([
    AttendanceModel.find(filtro).sort({ date: -1 }).skip(skip).limit(limit).lean(),
    AttendanceModel.countDocuments(filtro),
  ]);
  return { items, total };
}

/**
 * ¿Está el estudiante matriculado en esta materia (y grupo, si viene)? Con el
 * respaldo legado de `studentIds[]` en materia y grupo.
 */
export async function estaMatriculadoEnMateria(datos: {
  studentId: string;
  subjectId: string;
  groupId?: string;
  period: string;
}): Promise<boolean> {
  const matriculado = await EnrollmentModel.exists({
    studentId: datos.studentId,
    subjectId: datos.subjectId,
    period: datos.period,
    ...(datos.groupId ? { groupId: datos.groupId } : {}),
    deletedAt: null,
    enrollmentStatus: 'ACTIVE',
  });
  if (matriculado) return true;
  const legacySubject = await SubjectModel.exists({
    _id: datos.subjectId,
    studentIds: datos.studentId,
    deletedAt: null,
  });
  const legacyGroup = datos.groupId
    ? await GroupModel.exists({ _id: datos.groupId, studentIds: datos.studentId, deletedAt: null })
    : false;
  return Boolean(legacySubject || legacyGroup);
}

/** Duración de la clase: la pedida, la del horario o 90 minutos. */
async function duracionDeClase(durationMinutes: number | undefined, scheduleId: string | undefined): Promise<number> {
  const schedule = scheduleId
    ? await ScheduleModel.findOne({ _id: scheduleId, deletedAt: null }).lean()
    : null;
  return durationMinutes ?? Number(schedule?.durationMinutes ?? 90);
}

/** Guarda una marca (upsert por estudiante, materia y fecha) y devuelve también el estado anterior. */
export async function guardarAsistencia(datos: {
  studentId: string;
  subjectId: string;
  scheduleId?: string;
  date: Date;
  durationMinutes?: number;
  campos: Record<string, unknown>;
}) {
  const durationMinutes = await duracionDeClase(datos.durationMinutes, datos.scheduleId);
  const before = await AttendanceModel.findOne({
    studentId: datos.studentId,
    subjectId: datos.subjectId,
    date: datos.date,
    deletedAt: null,
  }).lean();
  const item = await AttendanceModel.findOneAndUpdate(
    { studentId: datos.studentId, subjectId: datos.subjectId, date: datos.date },
    { $set: { ...datos.campos, durationMinutes, origen: 'MANUAL' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { before, item };
}

/**
 * De los estudiantes dados, devuelve los que NO están matriculados en la
 * materia (y grupo, si viene). Una consulta para todo el lote, con el respaldo
 * legado (`studentIds[]` de materia y grupo).
 */
export async function estudiantesSinMatricula(datos: {
  ids: string[];
  subjectId: string;
  groupId?: string;
  period: string;
}): Promise<string[]> {
  const { ids } = datos;
  const matriculados = new Set(
    (await EnrollmentModel.find({
      subjectId: datos.subjectId,
      period: datos.period,
      studentId: { $in: ids },
      ...(datos.groupId ? { groupId: datos.groupId } : {}),
      deletedAt: null,
      enrollmentStatus: 'ACTIVE',
    }).select('studentId').lean()).map(e => String(e.studentId)),
  );
  if (matriculados.size < ids.length) {
    const [materiaLegada, grupoLegado] = await Promise.all([
      SubjectModel.findOne({ _id: datos.subjectId, deletedAt: null }).select('studentIds').lean(),
      datos.groupId ? GroupModel.findOne({ _id: datos.groupId, deletedAt: null }).select('studentIds').lean() : null,
    ]);
    for (const id of [...(materiaLegada?.studentIds ?? []), ...(grupoLegado?.studentIds ?? [])]) {
      matriculados.add(String(id));
    }
  }
  return ids.filter(id => !matriculados.has(id));
}

/** Escribe la lista de una clase con un único `bulkWrite` (los ids se castean aquí: bulkWrite no lo hace). */
export async function guardarListaDeClase(datos: {
  subjectId: string;
  groupId?: string;
  scheduleId?: string;
  teacherId: string;
  period: string;
  date: Date;
  durationMinutes?: number;
  registros: { studentId: string; present: boolean; lateMinutes: number; notes: string }[];
}) {
  const durationMinutes = await duracionDeClase(datos.durationMinutes, datos.scheduleId);

  type OperacionLote = Parameters<typeof AttendanceModel.bulkWrite>[0][number];

  const subjectId = new Types.ObjectId(datos.subjectId);
  const teacherId = new Types.ObjectId(datos.teacherId);
  const groupId = datos.groupId ? new Types.ObjectId(datos.groupId) : undefined;
  const scheduleId = datos.scheduleId ? new Types.ObjectId(datos.scheduleId) : undefined;

  const resultado = await AttendanceModel.bulkWrite(
    datos.registros.map<OperacionLote>(registro => ({
      updateOne: {
        filter: {
          studentId: new Types.ObjectId(registro.studentId),
          subjectId,
          date: datos.date,
        },
        update: {
          $set: {
            studentId: new Types.ObjectId(registro.studentId),
            subjectId,
            ...(groupId ? { groupId } : {}),
            ...(scheduleId ? { scheduleId } : {}),
            teacherId,
            period: datos.period,
            date: datos.date,
            durationMinutes,
            present: registro.present,
            lateMinutes: registro.lateMinutes,
            notes: registro.notes,
            origen: 'MANUAL',
          },
        },
        upsert: true,
      },
    })),
    // Sin orden: un registro que choque no debe frenar los siguientes, y el
    // resultado dice cuántos entraron de verdad.
    { ordered: false },
  );
  return { durationMinutes, creados: resultado.upsertedCount, actualizados: resultado.modifiedCount };
}

/** Marcas de un estudiante bajo un filtro ya acotado. */
export async function asistenciaDeEstudiante(filtro: Record<string, unknown>) {
  return AttendanceModel.find(filtro).lean();
}
