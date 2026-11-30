/**
 * Asistencia por QR: tipos, errores y utilidades compartidas por los módulos
 * de sesión, confirmación, cierre y lector (`attendance-qr-*.service.ts`).
 *
 * **Aquí viven los dos únicos estados del módulo** —la cola por sesión
 * (`colas`) y el conjunto de sesiones que este proceso lee (`activas`)—, para
 * que sean una sola instancia aunque los usen varios archivos.
 */
import { Types } from 'mongoose';
import { AttendanceSessionModel, type MotivoCierre } from '../../models/attendance-session.model.js';
import { StudentModel } from '../../models/student.model.js';
import * as puente from '../../shared/uniplanner.js';
import { env } from '../../shared/env.js';
import { emitToUser } from '../../shared/socket.js';
import { idDeEnlace } from '../../domains/uniplanner/link-id.js';
import { MOTIVO_YA_REGISTRADA } from '../../domains/attendance/qr-session.js';

/** Error con `statusCode`, para que `error.ts` lo traduzca y no caiga a 500. */
export class ErrorDeSesionQr extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErrorDeSesionQr';
  }
}

export type Actor = { id: string; role: string };

export type Enlace = {
  studentId: Types.ObjectId;
  linkId: string;
  uid: string;
  bloqueadoHasta: Date | null;
};

export type EstadoMarca = 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA';

export type Marca = {
  uid: string;
  studentId: Types.ObjectId | null;
  deviceId: string;
  creadaEn: Date;
  estado: EstadoMarca;
  /** Un `MotivoRechazo`, o `YA_REGISTRADA` en una aceptada que no escribió nada. */
  motivo: string | null;
  confirmadaEn?: Date | null;
  respondida: boolean;
  intentos?: number;
};

/** Aceptada sin escribir: ya tenía asistencia de esa materia ese día. */
export const yaRegistrada = (m: Marca) => m.estado === 'ACEPTADA' && m.motivo === MOTIVO_YA_REGISTRADA;

/** Las que ocupan a su estudiante y su teléfono en esta sesión. */
export const reserva = (m: Marca) => m.estado === 'PENDIENTE' || (m.estado === 'ACEPTADA' && !yaRegistrada(m));

export type Sesion = {
  _id: Types.ObjectId;
  subjectId: Types.ObjectId;
  groupId: Types.ObjectId | null;
  teacherId: Types.ObjectId;
  abiertaPor: Types.ObjectId;
  period: string;
  date: Date;
  durationMinutes: number;
  institutionId: string;
  estado: 'ABIERTA' | 'CERRADA';
  abiertaEn: Date;
  cierraEn: Date;
  cerradaEn: Date | null;
  motivoCierre: MotivoCierre | null;
  marcarAusentes: boolean;
  ausentesMarcados: number;
  secreto?: string;
  visibles: { materia: string; grupo: string; hora: string };
  nombreMateria?: string;
  nombreDocente?: string;
  bloqueoHasta?: Date | null;
  matriculados: { studentId: Types.ObjectId; groupId: Types.ObjectId | null }[];
  enlaces: Enlace[];
  marcas: Marca[];
  cursor: Date | null;
  cursorConfirmaciones?: Date | null;
  revision?: number;
};

export const oid = (id: string | Types.ObjectId) => new Types.ObjectId(String(id));

export function cargar(id: string, conSecreto = false): Promise<Sesion | null> {
  const consulta = AttendanceSessionModel.findById(id);
  if (conSecreto) consulta.select('+secreto');
  return consulta.lean<Sesion>().exec();
}

/**
 * Un docente ve las sesiones que abrió o las de sus materias. Si no, **404**:
 * un 403 confirmaría que ese id existe.
 */
export function exigirAcceso(sesion: Sesion | null, actor: Actor): Sesion {
  if (!sesion) throw new ErrorDeSesionQr(404, 'Sesión de asistencia no encontrada.');
  if (actor.role === 'ADMIN') return sesion;
  if (String(sesion.teacherId) === actor.id || String(sesion.abiertaPor) === actor.id) return sesion;
  throw new ErrorDeSesionQr(404, 'Sesión de asistencia no encontrada.');
}

/** Avisa a quien la mira. Por su sala: el nombre de la clase no es de todos. */
export function avisar(sesion: Pick<Sesion, '_id' | 'teacherId' | 'abiertaPor' | 'subjectId'>, conAsistencia: boolean) {
  const destinatarios = [...new Set([String(sesion.teacherId), String(sesion.abiertaPor)])];
  for (const usuario of destinatarios) {
    emitToUser(usuario, 'sync:update', {
      entity: 'attendanceSession',
      action: 'update',
      id: String(sesion._id),
    });
    if (conAsistencia) {
      emitToUser(usuario, 'sync:update', {
        entity: 'attendance',
        action: 'bulk',
        id: String(sesion.subjectId),
      });
    }
  }
}

// ── Serializar el trabajo sobre una sesión ───────────────────────────────────
//
// El lector y el botón de cerrar pueden llegar a la vez. Sin esto, el cierre
// escribiría los ausentes mientras el lector escribe como presente a alguien
// que escaneó en el último segundo, y el resultado dependería de cuál llegara
// antes a Atlas.

const colas = new Map<string, Promise<unknown>>();

export function enSerie<T>(id: string, tarea: () => Promise<T>): Promise<T> {
  const previa = colas.get(id) ?? Promise.resolve();
  const siguiente = previa.catch(() => undefined).then(tarea);
  const cola = siguiente.catch(() => undefined);
  colas.set(id, cola);
  void cola.then(() => {
    if (colas.get(id) === cola) colas.delete(id);
  });
  return siguiente;
}
// ── Enlaces ──────────────────────────────────────────────────────────────────

/** Los enlaces de UniPlanner de unos estudiantes, en una sola lectura. */
export async function leerEnlaces(
  institucion: string,
  estudiantes: { _id: unknown; code?: unknown }[],
): Promise<Enlace[]> {
  const estudiantePorEnlace = new Map<string, string>();
  for (const estudiante of estudiantes) {
    const id = idDeEnlace(institucion, String(estudiante.code ?? ''));
    if (id) estudiantePorEnlace.set(id, String(estudiante._id));
  }

  const encontrados = await puente.buscarEnlaces([...estudiantePorEnlace.keys()]);
  const enlaces: Enlace[] = [];
  for (const [linkId, enlace] of encontrados) {
    const studentId = estudiantePorEnlace.get(linkId);
    if (!studentId) continue;
    // Con el canal en «solo verificados», un enlace sin confirmar no identifica
    // a nadie: tampoco para marcar asistencia.
    if (env.UNIPLANNER_SOLO_VERIFICADOS && !enlace.verified) continue;
    enlaces.push({ studentId: oid(studentId), linkId, uid: enlace.uid, bloqueadoHasta: enlace.bloqueadoHasta });
  }
  return enlaces;
}

/**
 * Vuelve a mirar a los matriculados que no tenían enlace.
 *
 * Es el caso de quien instala UniPlanner en la propia clase, después de que el
 * docente abrió el QR. Sin esto su marca se rechazaría como «no matriculado»
 * aunque lo esté.
 */
export async function refrescarEnlaces(sesion: Sesion): Promise<Enlace[]> {
  const conEnlace = new Set(sesion.enlaces.map((e) => String(e.studentId)));
  const sinEnlace = sesion.matriculados.map((m) => m.studentId).filter((id) => !conEnlace.has(String(id)));
  if (sinEnlace.length === 0) return sesion.enlaces;

  const estudiantes = await StudentModel.find({ _id: { $in: sinEnlace }, deletedAt: null })
    .select('code')
    .lean();
  const nuevos = await leerEnlaces(sesion.institutionId, estudiantes);
  return [...sesion.enlaces, ...nuevos];
}

/** Sesiones abiertas que este proceso tiene que leer. */
export const activas = new Set<string>();
