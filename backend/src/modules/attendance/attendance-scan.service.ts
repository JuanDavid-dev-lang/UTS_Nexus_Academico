import { Types } from 'mongoose';
import { AttendanceModel } from '../../models/attendance.model.js';
import { GroupModel } from '../../models/group.model.js';
import { StudentModel } from '../../models/student.model.js';

/** Grupo vivo por id, o `null` si no existe. La comprobación de dueño la hace la ruta. */
export async function buscarGrupoActivo(groupId: string) {
  return GroupModel.findOne({ _id: groupId, deletedAt: null }).lean();
}

/** Cédula y nombre de los estudiantes dados, para cruzarlos con la planilla. */
export async function estudiantesDePlanilla(studentIds: string[]) {
  return StudentModel.find({ _id: { $in: studentIds }, deletedAt: null })
    .select('code fullName')
    .lean();
}

export type CasillaConfirmada = { studentId: string; presentes: boolean[] };

export type EntradaDeAuditoria = {
  action: 'CREATE' | 'UPDATE';
  entityId: string;
  before: unknown;
  after: unknown;
};

/**
 * Escritura del lote de una planilla confirmada, en pocas consultas y no en una
 * por casilla (ver el comentario de la ruta). Devuelve las entradas de
 * auditoría para que la ruta las registre con su actor.
 */
export async function guardarPlanilla(datos: {
  group: { subjectId: unknown; professorId?: unknown; period: string };
  groupId: string;
  fechas: Date[];
  durationMinutes: number;
  filas: CasillaConfirmada[];
}): Promise<{ guardados: number; auditoria: EntradaDeAuditoria[] }> {
  const { group, fechas, filas } = datos;
  // Los identificadores viajan como texto en el cuerpo, pero en el esquema
  // son ObjectId: `bulkWrite` no los convierte solo, a diferencia de
  // `findOneAndUpdate`. Sin esta conversión el filtro no casa con nada y
  // cada casilla se insertaría en vez de actualizar la que ya existe.
  const subjectId = group.subjectId;
  const groupObjectId = new Types.ObjectId(datos.groupId);
  const teacherObjectId = new Types.ObjectId(String(group.professorId));
  const studentIds = [...new Set(filas.map(fila => new Types.ObjectId(fila.studentId)))];

  const casillas: Array<{ studentId: Types.ObjectId; date: Date; present: boolean }> = [];
  for (const fila of filas) {
    for (let i = 0; i < fechas.length; i++) {
      casillas.push({
        studentId: new Types.ObjectId(fila.studentId),
        date: fechas[i] as Date,
        present: fila.presentes[i] as boolean,
      });
    }
  }

  /** Clave única de Asistencia (estudiante, materia, fecha), en texto. */
  const claveDe = (studentId: unknown, date: Date | string) =>
    `${String(studentId)}|${new Date(date).toISOString()}`;

  const rangoFechas = { $in: fechas };
  const previas = await AttendanceModel.find({
    studentId: { $in: studentIds },
    subjectId,
    date: rangoFechas,
    deletedAt: null,
  }).lean();
  const antesPorClave = new Map(
    previas.map(fila => [claveDe(String(fila.studentId), fila.date as Date), fila]),
  );

  await AttendanceModel.bulkWrite(
    casillas.map(casilla => ({
      updateOne: {
        filter: { studentId: casilla.studentId, subjectId, date: casilla.date },
        update: {
          $set: {
            present: casilla.present,
            durationMinutes: datos.durationMinutes,
            groupId: groupObjectId,
            teacherId: teacherObjectId,
            period: group.period,
            deletedAt: null,
            origen: 'PLANILLA',
            // Queda registrado de dónde salió el dato: si mañana alguien
            // reclama una falta, se puede saber que vino de una foto revisada
            // y no de un registro hecho en clase.
            notes: 'Importado desde una planilla fotografiada y revisada.',
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  const despues = await AttendanceModel.find({
    studentId: { $in: studentIds },
    subjectId,
    date: rangoFechas,
    deletedAt: null,
  }).lean();
  const despuesPorClave = new Map(
    despues.map(fila => [claveDe(String(fila.studentId), fila.date as Date), fila]),
  );

  const auditoria = casillas.map<EntradaDeAuditoria>(casilla => {
    const clave = claveDe(casilla.studentId, casilla.date);
    const antes = antesPorClave.get(clave) ?? null;
    return {
      action: antes ? 'UPDATE' : 'CREATE',
      entityId: String(despuesPorClave.get(clave)?._id ?? ''),
      before: antes,
      after: despuesPorClave.get(clave) ?? null,
    };
  });
  return { guardados: casillas.length, auditoria };
}
