/**
 * Asistencia por QR: lo que se confirma y se escribe mientras la lista está
 * abierta. Trae de Firestore las marcas nuevas y las confirmaciones, decide
 * (`domains/attendance/qr-session.ts`), escribe la asistencia y contesta en la
 * propia marca.
 */
import { AttendanceSessionModel } from '../../models/attendance-session.model.js';
import { AttendanceModel } from '../../models/attendance.model.js';
import { QrBindingModel } from '../../models/qr-binding.model.js';
import { StudentModel } from '../../models/student.model.js';
import * as puente from '../../shared/uniplanner.js';
import { env } from '../../shared/env.js';
import { auditChange } from '../../shared/audit.js';
import {
  confirmacionValida,
  enmascararDocumento,
  esReintentoValido,
  agotoIntentos,
  evaluarLote,
  MENSAJE_DE_RECHAZO,
  MENSAJE_YA_REGISTRADA,
  MOTIVO_YA_REGISTRADA,
  type MotivoRechazo,
} from '../../domains/attendance/qr-session.js';
import { debeRenovarBloqueo, finDelBloqueo } from '../../domains/periods/period-calendar.js';
import {
  avisar,
  oid,
  refrescarEnlaces,
  reserva,
  yaRegistrada,
  type EstadoMarca,
  type Enlace,
  type Marca,
  type Sesion,
} from './attendance-qr-comun.js';

/** Cuántas respuestas se escriben por pasada. El resto, en la siguiente. */
const RESPUESTAS_POR_PASADA = 60;

/** Estudiantes con asistencia **presente** de esta materia en este día. */
async function presentesDelDia(sesion: Sesion, studentIds: string[]): Promise<Set<string>> {
  if (studentIds.length === 0) return new Set();
  const filas = await AttendanceModel.find({
    subjectId: sesion.subjectId,
    date: sesion.date,
    present: true,
    deletedAt: null,
    studentId: { $in: studentIds.map(oid) },
  })
    .select('studentId')
    .lean();
  return new Set(filas.map((f) => String(f.studentId)));
}

/**
 * Estudiantes a los que el docente ya marcó **a mano** durante esta sesión
 * (ausente, o con su planilla). Su confirmación desde el teléfono no pisa esa
 * decisión: si el docente ve «confirmando» a alguien que no está en el salón y
 * lo marca ausente, la confirmación que llegue después desde el teléfono de un
 * amigo no lo deja presente.
 */
async function decididasPorDocente(sesion: Sesion, studentIds: string[]): Promise<Set<string>> {
  if (studentIds.length === 0) return new Set();
  const filas = await AttendanceModel.find({
    subjectId: sesion.subjectId,
    date: sesion.date,
    present: false,
    deletedAt: null,
    origen: { $ne: 'QR' },
    updatedAt: { $gte: sesion.abiertaEn },
    studentId: { $in: studentIds.map(oid) },
  })
    .select('studentId')
    .lean();
  return new Set(filas.map((f) => String(f.studentId)));
}

/**
 * Quién marcó por quién en este periodo (`QrBindingModel`), para las cuentas
 * y los estudiantes de esta tanda. Es lo que hace valer el bloqueo del enlace
 * aunque el enlace se borre y se recree en UniPlanner.
 */
async function vinculosDelSemestre(
  period: string,
  uids: string[],
  studentIds: string[],
): Promise<{ porUid: Map<string, string>; porEstudiante: Map<string, string> }> {
  const porUid = new Map<string, string>();
  const porEstudiante = new Map<string, string>();
  if (uids.length === 0 && studentIds.length === 0) return { porUid, porEstudiante };
  const filas = await QrBindingModel.find({
    period,
    $or: [{ uid: { $in: uids } }, { studentId: { $in: studentIds.map(oid) } }],
  })
    .select('uid studentId')
    .lean();
  for (const fila of filas) {
    porUid.set(fila.uid, String(fila.studentId));
    porEstudiante.set(String(fila.studentId), fila.uid);
  }
  return { porUid, porEstudiante };
}

/**
 * Ata cada cuenta al estudiante por el que acaba de quedar presente, para el
 * resto del periodo. `$setOnInsert`: el primer vínculo manda. Un choque con los
 * índices únicos solo puede venir de dos confirmaciones cruzadas en el mismo
 * instante, y entonces el que ya estaba se conserva.
 */
async function atarVinculos(sesion: Sesion, pares: { studentId: string; uid: string }[]): Promise<void> {
  if (pares.length === 0) return;
  try {
    await QrBindingModel.bulkWrite(
      pares.map(({ studentId, uid }) => ({
        updateOne: {
          filter: { period: sesion.period, studentId: oid(studentId) },
          update: { $setOnInsert: { uid, institutionId: sesion.institutionId, sessionId: sesion._id } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  } catch (err) {
    // Clave duplicada de una carrera: lo demás de la tanda ya se escribió.
    if ((err as { code?: number }).code !== 11000) throw err;
  }
}

/**
 * Trae de Firestore lo que llegó desde la última lectura —marcas nuevas y
 * confirmaciones—, lo decide y lo escribe. Devuelve si escribió alguna
 * asistencia.
 */
export async function procesarMarcas(sesion: Sesion): Promise<boolean> {
  const id = String(sesion._id);
  const [nuevasLeidas, confirmadasLeidas] = await Promise.all([
    puente.leerMarcas(id, sesion.cursor, 'createdAt'),
    puente.leerMarcas(id, sesion.cursorConfirmaciones ?? null, 'confirmedAt'),
  ]);

  let marcas = [...sesion.marcas];
  let enlaces = sesion.enlaces;
  let cursor = sesion.cursor;
  let cursorConfirmaciones = sesion.cursorConfirmaciones ?? null;
  const presentes: string[] = [];
  /** Si la lista de marcas cambió. Sin cambios no se escribe la sesión. */
  let marcasCambiaron = false;

  // ── 1. Marcas nuevas: vista previa, «ya registrada» o rechazo ─────────────
  if (nuevasLeidas.ok) {
    cursor = nuevasLeidas.marcas.at(-1)?.creadaEn ?? cursor;
    // Una cuenta ya vista solo vuelve a evaluarse si su marca anterior se
    // rechazó o quedó sin confirmar, y esta es un intento posterior.
    const previaPorUid = new Map(marcas.map((m) => [m.uid, m]));
    const nuevas = nuevasLeidas.marcas.filter((m) => {
      const previa = previaPorUid.get(m.uid);
      return !previa || esReintentoValido(previa, m);
    });

    // Pasado el tope no se evalúa, pero se contesta una vez: sin respuesta la
    // marca se quedaba «esperando» en el teléfono para siempre.
    const agotadas = nuevasLeidas.marcas.filter((m) => {
      const previa = previaPorUid.get(m.uid);
      return previa && agotoIntentos(previa, m);
    });
    if (agotadas.length > 0) {
      const porUid = new Map(agotadas.map((m) => [m.uid, m]));
      marcas = marcas.map((m) => {
        const nueva = porUid.get(m.uid);
        return nueva
          ? { ...m, creadaEn: nueva.creadaEn, estado: 'RECHAZADA', motivo: 'DEMASIADOS_INTENTOS', respondida: false }
          : m;
      });
      marcasCambiaron = true;
    }

    if (nuevas.length > 0) {
      if (nuevas.some((m) => !enlaces.some((e) => e.uid === m.uid))) {
        enlaces = await refrescarEnlaces(sesion);
      }
      const reintentos = new Set(nuevas.filter((m) => previaPorUid.has(m.uid)).map((m) => m.uid));
      marcas = marcas.filter((m) => !reintentos.has(m.uid));
      marcasCambiaron = true;

      const estudiantesPorUid = new Map<string, string[]>();
      for (const enlace of enlaces) {
        const lista = estudiantesPorUid.get(enlace.uid) ?? [];
        lista.push(String(enlace.studentId));
        estudiantesPorUid.set(enlace.uid, lista);
      }
      const candidatos = nuevas.flatMap((m) => estudiantesPorUid.get(m.uid) ?? []);
      const reservadas = marcas.filter(reserva);

      const [yaPresentes, vinculos] = await Promise.all([
        presentesDelDia(sesion, candidatos),
        vinculosDelSemestre(sesion.period, nuevas.map((m) => m.uid), candidatos),
      ]);
      const decisiones = evaluarLote(nuevas, {
        sesionId: id,
        secreto: String(sesion.secreto),
        abiertaEn: sesion.abiertaEn,
        cierraEn: sesion.cierraEn,
        estudiantesPorUid,
        aceptadas: new Set(reservadas.map((m) => String(m.studentId))),
        dispositivos: new Map(reservadas.filter((m) => m.deviceId).map((m) => [m.deviceId, m.uid])),
        yaPresentes,
        vinculos,
      });

      for (const { marca, decision } of decisiones) {
        const intentos = (previaPorUid.get(marca.uid)?.intentos ?? 0) + 1;
        const base = { uid: marca.uid, deviceId: marca.deviceId, creadaEn: marca.creadaEn, respondida: false, intentos };
        if (!decision.aceptada) {
          marcas.push({
            ...base,
            studentId: decision.studentId ? oid(decision.studentId) : null,
            estado: 'RECHAZADA',
            motivo: decision.motivo,
          });
        } else if (decision.yaRegistrada) {
          marcas.push({ ...base, studentId: oid(decision.studentId), estado: 'ACEPTADA', motivo: MOTIVO_YA_REGISTRADA });
        } else {
          // Vale, pero no se escribe hasta que confirme que es él y es su clase.
          marcas.push({ ...base, studentId: oid(decision.studentId), estado: 'PENDIENTE', motivo: null });
        }
      }
    }
  }

  // ── 2. Confirmaciones: ahora sí se escribe ───────────────────────────────
  if (confirmadasLeidas.ok) {
    cursorConfirmaciones = confirmadasLeidas.marcas.at(-1)?.confirmadaEn ?? cursorConfirmaciones;
    const confirmadas = confirmadasLeidas.marcas.filter((leida) =>
      marcas.some((m) => m.uid === leida.uid && m.estado === 'PENDIENTE' && leida.confirmadaEn),
    );

    if (confirmadas.length > 0) {
      // Entre la vista previa y la confirmación el docente pudo marcarlo a
      // mano: entonces no se pisa su marca, se le dice que ya estaba.
      const pendientesIds = confirmadas.flatMap((leida) => {
        const marca = marcas.find((m) => m.uid === leida.uid);
        return marca?.studentId ? [String(marca.studentId)] : [];
      });
      const [yaPresentes, decididas] = await Promise.all([
        presentesDelDia(sesion, pendientesIds),
        decididasPorDocente(sesion, pendientesIds),
      ]);
      marcasCambiaron = true;

      marcas = marcas.map((m) => {
        const leida = confirmadas.find((c) => c.uid === m.uid);
        if (!leida || m.estado !== 'PENDIENTE' || !leida.confirmadaEn) return m;
        if (!confirmacionValida(leida.confirmadaEn, sesion)) {
          return { ...m, estado: 'RECHAZADA', motivo: 'SESION_CERRADA', confirmadaEn: leida.confirmadaEn, respondida: false };
        }
        const studentId = String(m.studentId);
        if (yaPresentes.has(studentId)) {
          return { ...m, estado: 'ACEPTADA', motivo: MOTIVO_YA_REGISTRADA, confirmadaEn: leida.confirmadaEn, respondida: false };
        }
        if (decididas.has(studentId)) {
          return { ...m, estado: 'RECHAZADA', motivo: 'DECIDIDA_POR_DOCENTE', confirmadaEn: leida.confirmadaEn, respondida: false };
        }
        presentes.push(studentId);
        return { ...m, estado: 'ACEPTADA', motivo: null, confirmadaEn: leida.confirmadaEn, respondida: false };
      });
    }
  }

  if (presentes.length > 0) {
    await escribirPresentes(sesion, presentes);
    const uidDe = new Map(marcas.filter((m) => m.studentId).map((m) => [String(m.studentId), m.uid]));
    await atarVinculos(
      sesion,
      presentes.flatMap((studentId) => (uidDe.has(studentId) ? [{ studentId, uid: uidDe.get(studentId)! }] : [])),
    );
    enlaces = await renovarBloqueos(enlaces, presentes, sesion);
  }

  const cambio =
    marcasCambiaron ||
    enlaces !== sesion.enlaces ||
    cursor?.getTime() !== sesion.cursor?.getTime() ||
    cursorConfirmaciones?.getTime() !== sesion.cursorConfirmaciones?.getTime();
  if (!cambio) {
    // Nada nuevo: solo se reintentan las respuestas que no llegaron. Una
    // pasada vacía no escribe en la base.
    await responderPendientes(sesion, marcas);
    return false;
  }

  // La revisión evita pisar la lista si otra instancia la escribió entre la
  // lectura y aquí. La asistencia ya escrita es idempotente; la lista no.
  const escrito = await AttendanceSessionModel.updateOne(
    { _id: sesion._id, revision: sesion.revision ?? 0 },
    { $set: { marcas, cursor, cursorConfirmaciones, enlaces }, $inc: { revision: 1 } },
  );
  if (escrito.modifiedCount === 0) return presentes.length > 0;

  avisar(sesion, presentes.length > 0);
  await responderPendientes({ ...sesion, revision: (sesion.revision ?? 0) + 1 }, marcas);
  return presentes.length > 0;
}

/**
 * Presente a quien confirmó.
 *
 * `$set` solo del estado y el origen: si el docente ya había anotado un retraso
 * o una observación a mano, se conservan. `lateMinutes` **no se deduce** de la
 * hora del escaneo: esa hora dice cuándo apuntó la cámara, no cuándo llegó.
 */
async function escribirPresentes(sesion: Sesion, studentIds: string[]): Promise<void> {
  const grupoDe = new Map(sesion.matriculados.map((m) => [String(m.studentId), m.groupId]));

  await AttendanceModel.bulkWrite(
    studentIds.map((studentId) => ({
      updateOne: {
        // `bulkWrite` no castea: con el id en texto el filtro no casaría con
        // nada y el upsert crearía un duplicado en vez de actualizar.
        filter: { studentId: oid(studentId), subjectId: sesion.subjectId, date: sesion.date },
        update: {
          $set: { present: true, origen: 'QR', deletedAt: null },
          $setOnInsert: {
            groupId: grupoDe.get(studentId) ?? sesion.groupId ?? null,
            teacherId: sesion.teacherId,
            period: sesion.period,
            durationMinutes: sesion.durationMinutes,
            lateMinutes: 0,
            notes: '',
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  // Una entrada por tanda, no una por estudiante: lo que ocurrió fue «estos
  // confirmaron», y veinte filas idénticas esconden esa única acción.
  // `entityId` es la sesión y no «materia:fecha»: la auditoría lo guarda como
  // ObjectId, y un texto ahí no falla la petición — solo deja la entrada sin
  // escribir, que es peor.
  await auditChange({
    actorId: null,
    action: 'UPDATE',
    entity: 'Asistencia',
    entityId: String(sesion._id),
    before: null,
    after: {
      origen: 'QR',
      subjectId: String(sesion.subjectId),
      date: sesion.date.toISOString(),
      presentes: studentIds,
    },
  });
}

/**
 * Fija el enlace de quien acaba de confirmar hasta el fin del semestre.
 *
 * El fin es el mismo para todas las clases del semestre, así que se escribe
 * una vez por estudiante y semestre, no en cada clase: sería una escritura por
 * clase en el proyecto de otra aplicación para repetir la misma fecha.
 */
async function renovarBloqueos(
  enlaces: Enlace[],
  studentIds: string[],
  sesion: Pick<Sesion, 'period' | 'bloqueoHasta'>,
): Promise<Enlace[]> {
  // Sesiones abiertas antes de este campo: se calcula con la fecha por defecto.
  const hasta =
    sesion.bloqueoHasta ??
    finDelBloqueo({ periodo: sesion.period, finConfigurado: null, ahora: new Date(), offsetMinutos: env.CAMPUS_UTC_OFFSET_MIN });
  const marcaron = new Set(studentIds);
  const resultado: Enlace[] = [];

  for (const enlace of enlaces) {
    if (!marcaron.has(String(enlace.studentId)) || !debeRenovarBloqueo(enlace.bloqueadoHasta, hasta)) {
      resultado.push(enlace);
      continue;
    }
    const ok = await puente.bloquearEnlace(enlace.linkId, hasta);
    resultado.push(ok ? { ...enlace, bloqueadoHasta: hasta } : enlace);
  }
  return resultado;
}

/** Lo que se le escribe en la marca, según en qué punto esté. */
async function respuestasPara(sesion: Sesion, marcas: Marca[]) {
  const pendientes = marcas.filter((m) => m.estado === 'PENDIENTE' && m.studentId);
  const estudiantes = pendientes.length
    ? await StudentModel.find({ _id: { $in: pendientes.map((m) => m.studentId) } })
        .select('fullName code')
        .lean()
    : [];
  const porId = new Map(estudiantes.map((e) => [String(e._id), e]));

  return (marca: Marca): ((id: string) => Promise<boolean>) => {
    if (marca.estado === 'PENDIENTE') {
      const estudiante = porId.get(String(marca.studentId));
      return (id) =>
        puente.responderVistaPrevia(id, marca.uid, {
          studentName: String(estudiante?.fullName ?? ''),
          studentDocument: enmascararDocumento(String(estudiante?.code ?? '')),
          courseName: sesion.nombreMateria ?? '',
          courseCode: sesion.visibles.materia,
          group: sesion.visibles.grupo,
          startTime: sesion.visibles.hora,
          teacherName: sesion.nombreDocente ?? '',
        });
    }
    if (marca.estado === 'ACEPTADA') {
      return (id) =>
        puente.responderMarca(
          id,
          marca.uid,
          yaRegistrada(marca)
            ? { status: 'accepted', reason: MOTIVO_YA_REGISTRADA, message: MENSAJE_YA_REGISTRADA }
            : { status: 'accepted', reason: null, message: 'Asistencia registrada.' },
        );
    }
    return (id) =>
      puente.responderMarca(id, marca.uid, {
        status: 'rejected',
        reason: marca.motivo,
        message: MENSAJE_DE_RECHAZO[marca.motivo as MotivoRechazo] ?? 'Marca rechazada.',
      });
  };
}

/**
 * Contesta en Firestore las marcas que aún no tienen respuesta en su estado
 * actual: la vista previa a las pendientes, el resultado a las demás.
 *
 * Un fallo de red no pierde la respuesta: la marca queda `respondida: false` y
 * se reintenta en la pasada siguiente. La asistencia ya está escrita; lo que
 * falta es que el estudiante lo vea.
 */
export async function responderPendientes(sesion: Sesion, marcas: Marca[]): Promise<void> {
  const pendientes = marcas.filter((m) => !m.respondida).slice(0, RESPUESTAS_POR_PASADA);
  if (pendientes.length === 0) return;

  const id = String(sesion._id);
  const respuesta = await respuestasPara(sesion, pendientes);
  const respondidas: { uid: string; estado: EstadoMarca }[] = [];
  for (let i = 0; i < pendientes.length; i += 10) {
    const tanda = pendientes.slice(i, i + 10);
    const resultados = await Promise.all(tanda.map((marca) => respuesta(marca)(id)));
    tanda.forEach((marca, j) => {
      if (resultados[j]) respondidas.push({ uid: marca.uid, estado: marca.estado });
    });
  }

  // Por estado: marcar como contestada una vista previa no debe marcar
  // también el resultado que llegue después para la misma cuenta.
  for (const estado of ['PENDIENTE', 'ACEPTADA', 'RECHAZADA'] as const) {
    const uids = respondidas.filter((r) => r.estado === estado).map((r) => r.uid);
    if (uids.length === 0) continue;
    await AttendanceSessionModel.updateOne(
      { _id: sesion._id },
      { $set: { 'marcas.$[m].respondida': true } },
      { arrayFilters: [{ 'm.uid': { $in: uids }, 'm.estado': estado }] },
    );
  }
}
