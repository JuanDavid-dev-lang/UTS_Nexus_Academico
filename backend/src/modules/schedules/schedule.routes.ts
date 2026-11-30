import { Router } from 'express';
import { acotarPorAlcance } from '../../domains/scope/program-scope.js';
import multer from 'multer';
import { z } from 'zod';
import { identificar, requireRole } from '../../middlewares/auth.js';
import { emitToUser } from '../../shared/socket.js';
import { crearNotificacion, fechaCampus } from '../../shared/notify.js';
import { getProfessorScope } from '../../shared/professor-scope.js';
import { mlFetch } from '../../shared/ml-client.js';
import {
  actualizarFranja,
  cancelarFranja,
  confirmarImportacion,
  crearFranja,
  cruzarImportacion,
  listarFranjas,
  reordenarFranjas,
} from './schedule.service.js';

export const scheduleRouter = Router();
scheduleRouter.use(identificar);

/**
 * Avisa al docente de que su horario cambió.
 *
 * Con clave por día: mover cuatro franjas seguidas es UN cambio de horario para
 * quien lo recibe, no cuatro avisos. Y el evento de sincronización viaja
 * siempre, aunque el aviso se haya deduplicado: la pantalla abierta tiene que
 * repintarse en los cuatro casos.
 */
async function avisarCambioDeHorario(teacherId: string, actorId: string | undefined, detalle: string) {
  emitToUser(teacherId, 'sync:update', { entity: 'schedule', action: 'change', id: teacherId });
  // Si el propio docente acaba de moverlo, ya lo sabe: notificárselo sería
  // contarle lo que acaba de hacer.
  if (actorId === teacherId) return;

  await crearNotificacion({
    userId: teacherId,
    type: 'SCHEDULE',
    priority: 'IMPORTANT',
    title: 'Tu horario fue actualizado',
    message: detalle,
    dedupeKey: `schedule-changed:${teacherId}:${fechaCampus(new Date())}`,
    link: '/agenda',
    metadata: { teacherId },
  });
}

/** Un docente solo toca franjas de sus materias. */
async function puedeTocarMateria(
  usuario: { id: string; role: string } | undefined,
  subjectId: string,
): Promise<boolean> {
  if (usuario?.role !== 'PROFESSOR') return true;
  const scope = await getProfessorScope(usuario.id);
  return scope.subjectIds.includes(subjectId);
}

scheduleRouter.get('/', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (_req, res, next) => {
  try {
    let filter: Record<string, unknown> = { deletedAt: null };
    if (_req.user?.role === 'PROFESSOR') filter.teacherId = _req.user.id;
    // Coordinación y secretaría: el horario de sus carreras, no el de todas
    // las universidades.
    if (_req.alcance && !_req.alcance.total) {
      filter = acotarPorAlcance(filter, 'subjectId', _req.alcance.subjectIds);
    }
    const items = await listarFranjas(filter);
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
});

scheduleRouter.post('/', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      subjectId: z.string(),
      groupId: z.string().optional(),
      teacherId: z.string(),
      dayOfWeek: z.number().int().min(1).max(7),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      order: z.number().int().min(0).default(0),
      durationMinutes: z.number().int().min(30).max(300).default(90),
      classroom: z.string().default(''),
      modality: z.enum(['PRESENTIAL', 'VIRTUAL', 'HYBRID']).default('PRESENTIAL'),
    }).parse(req.body);

    if (!(await puedeTocarMateria(req.user, body.subjectId))) {
      return res.status(403).json({ ok: false, message: 'Subject not assigned' });
    }
    if (req.user?.role === 'PROFESSOR' && body.teacherId !== req.user.id) {
      return res.status(403).json({ ok: false, message: 'Forbidden' });
    }

    const item = await crearFranja(body);
    await avisarCambioDeHorario(String(item.teacherId), req.user?.id, 'Se agregó una clase a tu horario.');
    res.status(201).json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

scheduleRouter.patch('/:id', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      order: z.number().int().min(0).optional(),
      dayOfWeek: z.number().int().min(1).max(7).optional(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      durationMinutes: z.number().int().min(30).max(300).optional(),
      classroom: z.string().optional(),
      modality: z.enum(['PRESENTIAL', 'VIRTUAL', 'HYBRID']).optional(),
    }).parse(req.body);

    const filtro: Record<string, unknown> = { _id: req.params.id, deletedAt: null };
    // Sin esto, un docente podía mover la franja de otro conociendo su id.
    if (req.user?.role === 'PROFESSOR') filtro.teacherId = req.user.id;

    const item = await actualizarFranja(filtro, body);
    if (!item) return res.status(404).json({ ok: false, message: 'Not found' });

    await avisarCambioDeHorario(String(item.teacherId), req.user?.id, 'Una de tus clases cambió de horario o de aula.');
    res.json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

scheduleRouter.delete('/:id', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const filtro: Record<string, unknown> = { _id: req.params.id, deletedAt: null };
    if (req.user?.role === 'PROFESSOR') filtro.teacherId = req.user.id;

    // Baja lógica (ver `cancelarFranja`).
    const item = await cancelarFranja(filtro);
    if (!item) return res.status(404).json({ ok: false, message: 'Not found' });

    await avisarCambioDeHorario(String(item.teacherId), req.user?.id, 'Se retiró una clase de tu horario.');
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

scheduleRouter.post('/reorder', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      items: z.array(z.object({ id: z.string(), order: z.number().int().min(0) })).min(1),
    }).parse(req.body);

    const filtroBase: Record<string, unknown> = { deletedAt: null };
    if (req.user?.role === 'PROFESSOR') filtroBase.teacherId = req.user.id;

    await reordenarFranjas(filtroBase, body.items);

    // Reordenar es cosmético: cambia cómo se lista, no cuándo es la clase. Se
    // sincroniza, pero no genera notificación.
    emitToUser(req.user!.id, 'sync:update', { entity: 'schedule', action: 'reorder', id: String(body.items.length) });
    res.json({ ok: true, count: body.items.length });
  } catch (err) {
    next(err);
  }
});

// ── Importación del horario desde el reporte PDF de Academusoft ─────────────

const subirHorario = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

type SesionLeida = {
  codigo: string;
  nombre: string;
  grupo: string;
  dia: number;
  horaInicio: string;
  horaFin: string;
  aula: string;
  confianza: number;
  avisos: string[];
};

/**
 * Lee el reporte de horario y PROPONE las sesiones. No escribe nada: la
 * escritura es `/import/confirm`, con lo que el docente ya revisó. La
 * interpretación geométrica (qué columna es cada día) vive en el servicio de
 * visión, que es quien sabe leer PDF.
 */
scheduleRouter.post(
  '/import/scan',
  requireRole('ADMIN', 'PROFESSOR'),
  subirHorario.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ ok: false, message: 'Falta el PDF del horario.' });
      }
      const query = z.object({ period: z.string().min(4) }).parse(req.query);

      const formulario = new FormData();
      const bytes = new Uint8Array(req.file.buffer);
      formulario.append('file', new Blob([bytes]), req.file.originalname || 'horario.pdf');

      let lectura: { origen: string; avisos: string[]; sesiones: SesionLeida[] };
      try {
        // Sin `Content-Type`: lo compone `fetch` con su boundary a partir del
        // FormData. `mlFetch` añade el secreto compartido del servicio.
        const respuesta = await mlFetch('/vision/schedule', {
          method: 'POST',
          body: formulario,
          timeoutMs: 60_000,
        });
        if (!respuesta.ok) {
          const detalle = (await respuesta.json().catch(() => ({}))) as { detail?: string };
          return res.status(respuesta.status === 422 ? 400 : 502).json({
            ok: false,
            message: detalle.detail || 'El lector de horarios no pudo interpretar el archivo.',
          });
        }
        lectura = (await respuesta.json()) as typeof lectura;
      } catch {
        return res.status(503).json({
          ok: false,
          message: 'El servicio de lectura no está disponible. Inténtalo en unos minutos.',
        });
      }

      // Cruce con lo que el docente ya tiene (ver `cruzarImportacion`).
      const codigos = [...new Set(lectura.sesiones.map(s => s.codigo))];
      const { codigosExistentes, franjasExistentes } = await cruzarImportacion({
        codigos,
        period: query.period,
        professorId: req.user?.role === 'PROFESSOR' ? req.user.id : undefined,
        teacherId: req.user!.id,
      });

      res.json({
        ok: true,
        origen: lectura.origen,
        avisos: lectura.avisos,
        sesiones: lectura.sesiones.map(sesion => ({
          ...sesion,
          materiaExiste: codigosExistentes.has(sesion.codigo),
          franjaExiste: franjasExistentes.has(`${sesion.dia}:${sesion.horaInicio}`),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * Escribe lo revisado: crea la materia si falta (con su grupo del reporte) y
 * la franja del horario. Idempotente sobre la clave única de la franja
 * (materia, día, hora, docente): confirmar dos veces no duplica clases.
 */
scheduleRouter.post('/import/confirm', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      period: z.string().min(4),
      sesiones: z
        .array(
          z.object({
            codigo: z.string().min(2).max(12),
            nombre: z.string().min(1).max(120),
            grupo: z.string().max(12).default(''),
            dia: z.number().int().min(1).max(7),
            horaInicio: z.string().regex(/^\d{2}:\d{2}$/),
            horaFin: z.string().regex(/^\d{2}:\d{2}$/),
            aula: z.string().max(60).default(''),
          }),
        )
        .min(1)
        .max(60),
    }).parse(req.body);

    const teacherId = req.user!.id;

    const { materiasCreadas, franjasCreadas, franjasActualizadas, nuevas, idPorCodigo } =
      await confirmarImportacion(teacherId, body.period, body.sesiones);

    // Los avisos van juntos y al final, no uno por sesión dentro del bucle:
    // importar un horario de 20 franjas emitía 40 eventos de socket, y cada uno
    // hace que el cliente invalide su caché y vuelva a consultar.
    for (const codigo of nuevas) {
      emitToUser(teacherId, 'sync:update', { entity: 'subject', action: 'create', id: String(idPorCodigo.get(codigo)) });
    }
    if (nuevas.length > 0) emitToUser(teacherId, 'sync:update', { entity: 'group', action: 'bulk', id: body.period });
    emitToUser(teacherId, 'sync:update', { entity: 'schedule', action: 'bulk', id: body.period });

    await avisarCambioDeHorario(teacherId, req.user?.id, 'Se importó tu horario del semestre.');
    res.status(201).json({
      ok: true,
      materiasCreadas,
      franjasCreadas,
      franjasActualizadas,
    });
  } catch (err) {
    next(err);
  }
});
