/**
 * Asistencia por QR: abrir la lista de una clase y consultarla (sesiones
 * abiertas, vista del proyector y QR vigente).
 */
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import { AttendanceSessionModel } from '../../models/attendance-session.model.js';
import { EnrollmentModel } from '../../models/enrollment.model.js';
import { GroupModel } from '../../models/group.model.js';
import { ScheduleModel } from '../../models/schedule.model.js';
import { StudentModel } from '../../models/student.model.js';
import { SubjectModel } from '../../models/subject.model.js';
import * as puente from '../../shared/uniplanner.js';
import { env } from '../../shared/env.js';
import { auditChange } from '../../shared/audit.js';
import { getProfessorScope } from '../../shared/professor-scope.js';
import { exigirPeriodoAbierto } from '../../shared/period-guard.js';
import { fechaDeClaseDelDia, hoyEnElCampus } from '../../shared/class-date.js';
import {
  componerQr,
  finDeVentana,
  horaDePared,
  MENSAJE_DE_RECHAZO,
  SEGUNDOS_POR_VENTANA,
  ventanaDe,
  type MotivoRechazo,
} from '../../domains/attendance/qr-session.js';
import { finDelBloqueo } from '../../domains/periods/period-calendar.js';
import { AcademicPeriodModel } from '../../models/academic-period.model.js';
import { claveInstitucional, nombreDelDocente } from '../uniplanner/uniplanner.service.js';
import {
  ErrorDeSesionQr,
  activas,
  avisar,
  cargar,
  exigirAcceso,
  leerEnlaces,
  oid,
  type Actor,
} from './attendance-qr-comun.js';
import { cerrarSesion } from './attendance-qr-cierre.service.js';

export type AbrirSesion = {
  subjectId: string;
  /** El grupo al que se pasa lista. Obligatorio. */
  groupId: string;
  scheduleId?: string;
  minutos: number;
  marcarAusentes: boolean;
};

/**
 * Abre la sesión de una clase de hoy.
 *
 * Si la materia ya tiene una abierta, devuelve esa: abrir dos veces la misma
 * clase —un doble clic, la pantalla que se recarga— daría dos QR válidos y dos
 * listas que se pisan.
 */
export async function abrirSesion(
  input: AbrirSesion,
  actor: Actor,
): Promise<{ id: string; existente: boolean }> {
  if (!puente.configurado()) {
    throw new ErrorDeSesionQr(
      409,
      'El puente con UniPlanner no está configurado en este servidor: no se puede pasar lista por QR.',
    );
  }

  const materia = await SubjectModel.findOne({ _id: input.subjectId, deletedAt: null })
    .select('name code period professorId')
    .lean();
  if (!materia) throw new ErrorDeSesionQr(404, 'Materia no encontrada.');

  // **La lista es de un grupo**, no de la materia, y el grupo se pide siempre:
  // en la UTS una materia (PIS701) tiene varios grupos (A194, A193, B212) con
  // estudiantes, horario y a veces docente distintos. Sin grupo, el QR juntaba
  // a todos, el estudiante no veía su grupo en la confirmación y al cerrar
  // quedaban ausentes los de un grupo que ese día no tenía clase.
  const grupo = await GroupModel.findOne({ _id: input.groupId, subjectId: materia._id, deletedAt: null })
    .select('name period')
    .lean();
  if (!grupo) throw new ErrorDeSesionQr(404, 'Ese grupo no es de esta materia.');
  const grupoId = String(grupo._id);

  if (actor.role === 'PROFESSOR') {
    const alcance = await getProfessorScope(actor.id);
    if (!alcance.subjectIds.includes(input.subjectId)) {
      throw new ErrorDeSesionQr(403, 'Esa materia no está asignada a tu cuenta.');
    }
    if (grupoId && !alcance.groupIds.includes(grupoId)) {
      throw new ErrorDeSesionQr(403, 'Ese grupo no está asignado a tu cuenta.');
    }
  }

  const teacherId = actor.role === 'PROFESSOR' ? actor.id : String(materia.professorId);
  const period = String(grupo?.period ?? materia.period);
  await exigirPeriodoAbierto(period, 'attendance');

  // La de este docente: dos docentes de la misma materia (grupos distintos,
  // un suplente) abren cada uno la suya.
  const abierta = await AttendanceSessionModel.findOne({
    subjectId: materia._id,
    groupId: grupo._id,
    teacherId: oid(teacherId),
    estado: 'ABIERTA',
  })
    .select('_id cierraEn')
    .lean();
  if (abierta) {
    if (abierta.cierraEn.getTime() > Date.now()) return { id: String(abierta._id), existente: true };
    // Vencida y todavía sin cerrar: el lector aún no pasó. Se cierra ahora
    // para que la nueva no conviva con una que sigue escribiendo.
    await cerrarSesion(String(abierta._id), null);
  }

  const institucion = await claveInstitucional(input.subjectId);
  if (!institucion) {
    throw new ErrorDeSesionQr(
      409,
      'No se sabe a qué institución pertenece esta materia, y sin eso no se encuentra a nadie en UniPlanner.',
    );
  }

  // Un docente pasa lista a **sus** matriculados: sin esto veía nombre y código
  // de los grupos de otro docente de la misma materia y, al cerrar, los dejaba
  // ausentes un día en que no tenían clase con él.
  const matriculas = await EnrollmentModel.find({
    subjectId: materia._id,
    period,
    enrollmentStatus: 'ACTIVE',
    deletedAt: null,
    ...(grupo ? { groupId: grupo._id } : {}),
    ...(actor.role === 'PROFESSOR' ? { professorId: oid(actor.id) } : {}),
  })
    .select('studentId groupId')
    .lean();

  const matriculados = new Map<string, { studentId: Types.ObjectId; groupId: Types.ObjectId | null }>();
  for (const m of matriculas) {
    matriculados.set(String(m.studentId), {
      studentId: m.studentId as Types.ObjectId,
      groupId: (m.groupId as Types.ObjectId | null) ?? null,
    });
  }
  if (matriculados.size === 0) {
    throw new ErrorDeSesionQr(409, 'No hay estudiantes matriculados en esta clase.');
  }

  const [estudiantes, horario, docente, periodoDoc] = await Promise.all([
    StudentModel.find({ _id: { $in: [...matriculados.values()].map((m) => m.studentId) }, deletedAt: null })
      .select('code')
      .lean(),
    input.scheduleId
      ? ScheduleModel.findOne({ _id: input.scheduleId, subjectId: materia._id, deletedAt: null })
          .select('startTime durationMinutes')
          .lean()
      : null,
    nombreDelDocente(teacherId),
    AcademicPeriodModel.findOne({ period }).select('endsOn').lean<{ endsOn?: string | null } | null>(),
  ]);
  const enlaces = await leerEnlaces(institucion, estudiantes);

  const ahora = new Date();
  const cierraEn = new Date(ahora.getTime() + input.minutos * 60_000);
  const visibles = {
    materia: String(materia.code ?? ''),
    grupo: String(grupo?.name ?? ''),
    hora: horario?.startTime ?? horaDePared(ahora, env.CAMPUS_UTC_OFFSET_MIN),
  };

  const datosDeSesion = {
    subjectId: materia._id,
    groupId: grupo?._id ?? null,
    scheduleId: horario?._id ?? null,
    teacherId: oid(teacherId),
    abiertaPor: oid(actor.id),
    period,
    date: fechaDeClaseDelDia(hoyEnElCampus(ahora)),
    durationMinutes: Number(horario?.durationMinutes ?? 90),
    institutionId: institucion,
    abiertaEn: ahora,
    cierraEn,
    marcarAusentes: input.marcarAusentes,
    secreto: randomBytes(32).toString('hex'),
    visibles,
    nombreMateria: String(materia.name ?? ''),
    nombreDocente: docente ?? '',
    bloqueoHasta: finDelBloqueo({
      periodo: period,
      finConfigurado: periodoDoc?.endsOn ?? null,
      ahora,
      offsetMinutos: env.CAMPUS_UTC_OFFSET_MIN,
    }),
    matriculados: [...matriculados.values()],
    enlaces,
  };
  let creada;
  try {
    creada = await AttendanceSessionModel.create(datosDeSesion);
  } catch (err) {
    // El índice único cerró la carrera del doble clic: la otra petición ya la
    // abrió, y esta devuelve esa.
    if ((err as { code?: number }).code !== 11000) throw err;
    const ganadora = await AttendanceSessionModel.findOne({
      subjectId: materia._id,
      groupId: grupo._id,
      teacherId: oid(teacherId),
      estado: 'ABIERTA',
    })
      .select('_id')
      .lean();
    if (!ganadora) throw err;
    return { id: String(ganadora._id), existente: true };
  }
  const id = String(creada._id);

  const publicada = await puente.publicarSesion(id, {
    institutionId: institucion,
    courseCode: visibles.materia,
    courseName: String(materia.name ?? ''),
    group: visibles.grupo,
    teacherName: docente ?? '',
    term: period,
    startsAt: ahora,
    closesAt: cierraEn,
  });
  if (!publicada) {
    // Sin la sesión en Firestore las reglas de UniPlanner no dejan crear
    // ninguna marca: un QR en pantalla que nadie puede usar es peor que un
    // error ahora.
    await AttendanceSessionModel.deleteOne({ _id: creada._id });
    throw new ErrorDeSesionQr(
      424,
      'No se pudo publicar la clase en UniPlanner. Revisa la conexión del servidor e inténtalo de nuevo.',
    );
  }

  activas.add(id);
  avisar(creada, false);
  await auditChange({
    actorId: actor.id,
    action: 'CREATE',
    entity: 'SesionAsistencia',
    entityId: id,
    before: null,
    after: {
      subjectId: input.subjectId,
      groupId: grupoId,
      period,
      minutos: input.minutos,
      marcarAusentes: input.marcarAusentes,
      matriculados: matriculados.size,
      conUniPlanner: enlaces.length,
    },
  });

  return { id, existente: false };
}

// ── Lectura para el docente ──────────────────────────────────────────────────

export async function sesionesAbiertas(actor: Actor, subjectId?: string) {
  const filtro: Record<string, unknown> = { estado: 'ABIERTA' };
  if (actor.role === 'PROFESSOR') filtro.$or = [{ teacherId: oid(actor.id) }, { abiertaPor: oid(actor.id) }];
  if (subjectId) filtro.subjectId = oid(subjectId);

  const sesiones = await AttendanceSessionModel.find(filtro)
    .select('_id subjectId groupId cierraEn')
    .sort({ abiertaEn: -1 })
    .limit(20)
    .lean();
  return sesiones.map((s) => ({
    id: String(s._id),
    subjectId: String(s.subjectId),
    groupId: s.groupId ? String(s.groupId) : null,
  }));
}

/** Estado de la sesión y de cada matriculado, para la pantalla del proyector. */
export async function vistaDeSesion(id: string, actor: Actor) {
  const sesion = exigirAcceso(await cargar(id), actor);

  const [materia, estudiantes] = await Promise.all([
    SubjectModel.findById(sesion.subjectId).select('name code').lean(),
    StudentModel.find({ _id: { $in: sesion.matriculados.map((m) => m.studentId) } })
      .select('fullName code photoUrl')
      .lean(),
  ]);

  const nombrePorId = new Map(estudiantes.map((e) => [String(e._id), String(e.fullName ?? '')]));
  const conEnlace = new Set(sesion.enlaces.map((e) => String(e.studentId)));
  const aceptadaPorId = new Map(
    sesion.marcas.filter((m) => m.estado === 'ACEPTADA').map((m) => [String(m.studentId), m]),
  );
  const pendientes = new Set(
    sesion.marcas.filter((m) => m.estado === 'PENDIENTE').map((m) => String(m.studentId)),
  );

  const alumnos = estudiantes
    .map((e) => {
      const marca = aceptadaPorId.get(String(e._id));
      const estado = marca
        ? ('PRESENTE' as const)
        : pendientes.has(String(e._id))
          ? ('CONFIRMANDO' as const)
          : ('SIN_MARCA' as const);
      return {
        studentId: String(e._id),
        fullName: String(e.fullName ?? ''),
        code: String(e.code ?? ''),
        photoUrl: (e.photoUrl as string | null) ?? null,
        enlazado: conEnlace.has(String(e._id)),
        estado,
        marcadaEn: (marca?.confirmadaEn ?? marca?.creadaEn)?.toISOString() ?? null,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));

  const rechazos = sesion.marcas
    .filter((m) => m.estado === 'RECHAZADA')
    .map((m) => ({
      motivo: m.motivo as MotivoRechazo,
      mensaje: MENSAJE_DE_RECHAZO[m.motivo as MotivoRechazo] ?? 'Marca rechazada.',
      fullName: m.studentId ? (nombrePorId.get(String(m.studentId)) ?? null) : null,
      creadaEn: m.creadaEn.toISOString(),
    }))
    .reverse();

  const abierta = sesion.estado === 'ABIERTA';
  return {
    id: String(sesion._id),
    estado: sesion.estado,
    subjectId: String(sesion.subjectId),
    subjectName: String(materia?.name ?? ''),
    subjectCode: String(materia?.code ?? ''),
    grupo: sesion.visibles.grupo,
    hora: sesion.visibles.hora,
    period: sesion.period,
    date: sesion.date.toISOString(),
    abiertaEn: sesion.abiertaEn.toISOString(),
    cierraEn: sesion.cierraEn.toISOString(),
    cerradaEn: sesion.cerradaEn?.toISOString() ?? null,
    motivoCierre: sesion.motivoCierre,
    marcarAusentes: sesion.marcarAusentes,
    ausentesMarcados: sesion.ausentesMarcados,
    // Lo cuenta el servidor: el reloj del equipo del aula no tiene por qué ir
    // bien, y una cuenta atrás que miente hace cerrar la lista antes de tiempo.
    restanteMs: abierta ? Math.max(0, sesion.cierraEn.getTime() - Date.now()) : 0,
    resumen: {
      matriculados: sesion.matriculados.length,
      conUniPlanner: conEnlace.size,
      presentes: aceptadaPorId.size,
      confirmando: pendientes.size,
      rechazadas: rechazos.length,
    },
    alumnos,
    rechazos,
  };
}

/**
 * El contenido del QR ahora mismo, y cuándo pedir el siguiente.
 *
 * Lo compone el servidor: el secreto no sale de aquí, así que ningún cliente
 * podría calcularlo. `refrescarEnMs` es relativo para que la pantalla no dependa
 * de que su reloj coincida con este.
 */
export async function qrVigente(id: string, actor: Actor) {
  const sesion = exigirAcceso(await cargar(id, true), actor);
  const ahora = new Date();
  if (sesion.estado !== 'ABIERTA' || ahora > sesion.cierraEn) {
    throw new ErrorDeSesionQr(409, 'Esta lista ya no acepta marcas.');
  }

  const ventana = ventanaDe(ahora);
  return {
    contenido: componerQr({ sesionId: id, ventana, ...sesion.visibles }, String(sesion.secreto)),
    refrescarEnMs: finDeVentana(ventana).getTime() - ahora.getTime(),
    segundosPorVentana: SEGUNDOS_POR_VENTANA,
  };
}
