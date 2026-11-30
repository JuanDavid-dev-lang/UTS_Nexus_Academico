/**
 * Asistencia por QR: cierre de la lista. Quien no escaneó o no confirmó y no
 * tenía marca de ese día queda ausente; lo que el docente ya marcó a mano no
 * se toca.
 */
import { AttendanceSessionModel, type MotivoCierre } from '../../models/attendance-session.model.js';
import { AttendanceModel } from '../../models/attendance.model.js';
import * as puente from '../../shared/uniplanner.js';
import { auditChange } from '../../shared/audit.js';
import { estadoDePeriodo } from '../../shared/period-guard.js';
import { puedeEscribir } from '../../domains/periods/period-lifecycle.js';
import {
  activas,
  avisar,
  cargar,
  enSerie,
  exigirAcceso,
  oid,
  type Actor,
  type Sesion,
} from './attendance-qr-comun.js';
import { procesarMarcas, responderPendientes } from './attendance-qr-confirmacion.service.js';

// ── Cerrar ───────────────────────────────────────────────────────────────────

/**
 * Ausente a quien no escaneó **y no tenía marca de ese día**.
 *
 * Solo `$setOnInsert`: lo que el docente ya marcó a mano —el que no tiene
 * teléfono, el que llegó y se le marcó presente— no se pisa.
 */
async function escribirAusentes(sesion: Sesion): Promise<number> {
  const presentes = new Set(
    sesion.marcas.filter((m) => m.estado === 'ACEPTADA').map((m) => String(m.studentId)),
  );
  const faltan = sesion.matriculados.filter((m) => !presentes.has(String(m.studentId)));
  if (faltan.length === 0) return 0;

  const resultado = await AttendanceModel.bulkWrite(
    faltan.map((m) => ({
      updateOne: {
        filter: { studentId: m.studentId, subjectId: sesion.subjectId, date: sesion.date },
        update: {
          $setOnInsert: {
            present: false,
            origen: 'QR',
            groupId: m.groupId ?? sesion.groupId ?? null,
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
  return resultado.upsertedCount;
}

/** Cierra una sesión ya cargada. Se llama siempre dentro de `enSerie`. */
export async function cerrarInterno(sesion: Sesion, actorId: string | null, motivo: MotivoCierre): Promise<void> {
  const id = String(sesion._id);
  const cerradaEn = new Date(Math.min(Date.now(), sesion.cierraEn.getTime()));

  // Con el periodo en cierre no se escribe nada más: la marca quedaría fuera
  // de la fotografía del semestre.
  const escribible = puedeEscribir(await estadoDePeriodo(sesion.period), 'attendance');
  const motivoFinal: MotivoCierre = escribible ? motivo : 'PERIODO';

  // Primero se cierra allá, para que las reglas no admitan marcas nuevas, y
  // después se lee lo último que llegó hasta ese momento. Si falla, se anota y
  // el barrido lo reintenta: con la sesión abierta allá las reglas seguirían
  // admitiendo marcas que aquí ya nadie lee.
  const cerradaAlla = await puente.cerrarSesionPublicada(id, cerradaEn);

  let ausentes = 0;
  let escribio = false;
  if (escribible) escribio = await procesarMarcas({ ...sesion, cierraEn: cerradaEn });

  const actual = await cargar(id);
  if (actual) {
    // Quien vio su vista previa y no confirmó no queda presente, y se le dice:
    // si sigue mirando el teléfono, no puede quedarse esperando para siempre.
    if (actual.marcas.some((m) => m.estado === 'PENDIENTE')) {
      // Solo las que siguen pendientes **en la base**: reescribir la lista
      // entera podía deshacer una confirmación que otra instancia aceptó entre
      // la lectura y esta escritura.
      await AttendanceSessionModel.updateOne(
        { _id: sesion._id },
        {
          $set: {
            'marcas.$[m].estado': 'RECHAZADA',
            'marcas.$[m].motivo': 'SIN_CONFIRMAR',
            'marcas.$[m].respondida': false,
          },
          $inc: { revision: 1 },
        },
        { arrayFilters: [{ 'm.estado': 'PENDIENTE' }] },
      );
      const recargada = await cargar(id);
      if (recargada) {
        await responderPendientes(recargada, recargada.marcas);
        actual.marcas = recargada.marcas;
      }
    }
    if (escribible && actual.marcarAusentes) ausentes = await escribirAusentes(actual);
  }

  await AttendanceSessionModel.updateOne(
    { _id: sesion._id, estado: 'ABIERTA' },
    {
      $set: {
        estado: 'CERRADA',
        cierraEn: cerradaEn,
        cerradaEn,
        cerradaPor: actorId ? oid(actorId) : null,
        motivoCierre: motivoFinal,
        ausentesMarcados: ausentes,
        cierrePendiente: !cerradaAlla,
      },
    },
  );
  activas.delete(id);
  avisar(sesion, escribio || ausentes > 0);

  const final = await cargar(id);
  await auditChange({
    actorId,
    action: 'UPDATE',
    entity: 'SesionAsistencia',
    entityId: id,
    before: { estado: 'ABIERTA' },
    after: {
      estado: 'CERRADA',
      motivo: motivoFinal,
      presentes: final?.marcas.filter((m) => m.estado === 'ACEPTADA').length ?? 0,
      rechazadas: final?.marcas.filter((m) => m.estado === 'RECHAZADA').length ?? 0,
      ausentesMarcados: ausentes,
    },
  });
}

/**
 * Cierra la sesión ahora. `actor` nulo = la cierra el sistema.
 *
 * Idempotente: cerrar una cerrada no hace nada y devuelve lo que ya había.
 */
export async function cerrarSesion(id: string, actor: Actor | null): Promise<void> {
  await enSerie(id, async () => {
    const sesion = await cargar(id, true);
    if (actor) exigirAcceso(sesion, actor);
    if (!sesion || sesion.estado !== 'ABIERTA') return;
    await cerrarInterno(sesion, actor?.id ?? null, actor ? 'DOCENTE' : 'VENCIDA');
  });
}
