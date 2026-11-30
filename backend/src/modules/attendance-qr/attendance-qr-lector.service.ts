/**
 * Asistencia por QR: el lector. Cada pocos segundos atiende las sesiones
 * abiertas que este proceso conoce, y cada minuto busca en la base las que no
 * conoce (otra instancia, o abiertas antes de un reinicio).
 */
import { Types } from 'mongoose';
import { AttendanceSessionModel } from '../../models/attendance-session.model.js';
import * as puente from '../../shared/uniplanner.js';
import { estadoDePeriodo } from '../../shared/period-guard.js';
import { puedeEscribir } from '../../domains/periods/period-lifecycle.js';
import { activas, cargar, enSerie } from './attendance-qr-comun.js';
import { procesarMarcas } from './attendance-qr-confirmacion.service.js';
import { cerrarInterno } from './attendance-qr-cierre.service.js';

/** Cada cuánto se leen las marcas nuevas mientras hay una sesión abierta. */
export const SEGUNDOS_ENTRE_LECTURAS = 3;

/**
 * Cada cuánto se buscan en la base sesiones abiertas que este proceso no
 * conoce: las de otra instancia, o las que quedaron abiertas en un reinicio.
 */
const MS_ENTRE_BARRIDOS = 60_000;
/** Sesiones que el lector atiende a la vez en cada pasada. */
const SESIONES_EN_PARALELO = 8;

/** Una pasada del lector sobre una sesión. */
async function procesarSesion(id: string): Promise<void> {
  await enSerie(id, async () => {
    const sesion = await cargar(id, true);
    if (!sesion || sesion.estado !== 'ABIERTA') {
      activas.delete(id);
      return;
    }

    const vencida = Date.now() > sesion.cierraEn.getTime();
    const escribible = puedeEscribir(await estadoDePeriodo(sesion.period), 'attendance');
    if (vencida || !escribible) {
      await cerrarInterno(sesion, null, 'VENCIDA');
      return;
    }
    await procesarMarcas(sesion);
  });
}

// ── Lector ───────────────────────────────────────────────────────────────────

let ultimoBarrido = 0;

/**
 * Una pasada del lector sobre todas las sesiones abiertas.
 *
 * Cada pocos segundos pregunta a Firestore por lo nuevo de cada sesión que
 * conoce. A la base solo va una vez por minuto, a buscar las que no conoce: las
 * que abrió otra instancia o las que quedaron abiertas tras un reinicio. Sin
 * sesiones abiertas no hace ninguna llamada a Firestore.
 */
export async function procesarSesionesAbiertas(): Promise<{ sesiones: number }> {
  if (Date.now() - ultimoBarrido > MS_ENTRE_BARRIDOS) {
    ultimoBarrido = Date.now();
    const abiertas = await AttendanceSessionModel.find({ estado: 'ABIERTA' }).select('_id').lean();
    for (const sesion of abiertas) activas.add(String(sesion._id));
    await reintentarCierresPublicados();
  }

  // Varias a la vez, con tope: en serie, sesenta clases a las siete tardaban
  // más de una pasada, y un solo tiempo de espera de Firestore retrasaba a
  // todas las demás.
  const pendientes = [...activas];
  const trabajar = async () => {
    for (let id = pendientes.shift(); id; id = pendientes.shift()) {
      try {
        await procesarSesion(id);
      } catch (err) {
        console.warn(`[asistencia-qr] fallo procesando la sesión ${id}:`, err instanceof Error ? err.message : err);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SESIONES_EN_PARALELO, pendientes.length) }, trabajar));
  return { sesiones: activas.size };
}

/**
 * Cierra en Firestore las sesiones que aquí se cerraron y allá no (un fallo de
 * red al cerrar). Sin esto las reglas seguían admitiendo marcas hasta
 * `closesAt` y quedaban sin contestar.
 */
async function reintentarCierresPublicados(): Promise<void> {
  const pendientes = await AttendanceSessionModel.find({ estado: 'CERRADA', cierrePendiente: true })
    .select('_id cerradaEn')
    .limit(50)
    .lean<{ _id: Types.ObjectId; cerradaEn: Date | null }[]>();
  for (const sesion of pendientes) {
    const ok = await puente.cerrarSesionPublicada(String(sesion._id), sesion.cerradaEn ?? new Date());
    if (ok) await AttendanceSessionModel.updateOne({ _id: sesion._id }, { $set: { cierrePendiente: false } });
  }
}
