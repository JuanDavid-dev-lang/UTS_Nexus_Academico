import { Router } from 'express';
import { dentroDelAlcanceDePrograma } from '../../domains/scope/program-scope.js';
import { z } from 'zod';
import { identificar, requireRole } from '../../middlewares/auth.js';
import { getProfessorScope } from '../../shared/professor-scope.js';
import { emitToUser } from '../../shared/socket.js';
import type { AcademicFilter, AcademicRecord } from '../../shared/academic.service.js';
import {
  abrirSeguimiento,
  anotarIntervencion,
  buscarCasoPorSeguimiento,
  cerrarSeguimiento,
  haySeguimientoEnCurso,
  registrosDelPeriodo,
  seguimientosAnotados,
  seguimientosDelCaso,
  totalesGlobales,
} from './analytics.service.js';
import { cortesEnAlerta } from '../../domains/risk/alerta-corte.js';

export const analyticsRouter = Router();

analyticsRouter.use(identificar);

/**
 * Filtro académico según el rol.
 *
 * Punto único a propósito: el panel y el listado de riesgo son las dos
 * pantallas donde un acotado que falte no se ve como un error, se ve como una
 * cifra más alta. Coordinación y secretaría se acotan por sus materias; un
 * docente por las suyas; un estudiante por su expediente.
 */
async function scopedFilter(req: any): Promise<AcademicFilter> {
  if (req.user?.role === 'PROFESSOR') return { teacherId: req.user.id };
  if (req.user?.role === 'STUDENT') return { studentId: req.user.studentId };
  if (req.alcance && !req.alcance.total) return { subjectIds: req.alcance.subjectIds };
  return {};
}

/** `?period=AAAA-N` opcional: sin él, el semestre vigente (ver `registrosDelPeriodo`). */
const consultaDePeriodo = z.object({ period: z.string().regex(/^\d{4}-[12]$/).optional() });

analyticsRouter.get('/dashboard', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR', 'STUDENT'), async (req, res, next) => {
  try {
    const { period } = consultaDePeriodo.parse(req.query);
    const filter = await scopedFilter(req);
    const esDocente = req.user?.role === 'PROFESSOR';
    const [records, scopeDocente] = await Promise.all([
      registrosDelPeriodo(filter, period),
      esDocente ? getProfessorScope(req.user!.id) : Promise.resolve(null),
    ]);

    // Totales de estudiantes/materias (alcance real por rol).
    let totalStudents: number;
    let totalSubjects: number;
    if (esDocente && scopeDocente) {
      const scope = scopeDocente;
      totalStudents = scope.studentIds.length;
      totalSubjects = scope.subjectIds.length;
    } else if (req.user?.role === 'STUDENT') {
      totalStudents = 1;
      totalSubjects = new Set(records.map(r => r.subjectId)).size;
    } else if (req.alcance && !req.alcance.total) {
      // Coordinación y secretaría cuentan lo suyo. Con el conteo global, el
      // panel de una carrera mostraba los estudiantes de la institución entera
      // junto a los promedios de esa sola carrera: dos cifras que no hablan de
      // lo mismo, una al lado de la otra.
      totalStudents = req.alcance.studentIds.length;
      totalSubjects = req.alcance.subjectIds.length;
    } else {
      ({ totalStudents, totalSubjects } = await totalesGlobales());
    }

    // Promedio ACTUAL (parcial): refleja el desempeño con lo ya calificado.
    const conNotas = records.filter(r => r.tieneNotas);
    const averageGrade = conNotas.length
      ? Number((conNotas.reduce((sum, r) => sum + r.riesgo.notaActual, 0) / conNotas.length).toFixed(2))
      : 0;

    // Asistencia: promedio de los porcentajes ponderados por registro.
    const sumaPorcentajes = records.reduce((s, r) => s + r.riesgo.porcentajeAsistencia, 0);
    const averageAttendance = records.length ? Number((sumaPorcentajes / records.length).toFixed(2)) : 0;

    // Agregación a nivel de estudiante (un alumno puede tener varias materias).
    const porEstudiante = new Map<string, { graded: number; failed: number; riesgo: boolean }>();
    for (const r of records) {
      const cur = porEstudiante.get(r.studentId) ?? { graded: 0, failed: 0, riesgo: false };
      if (r.tieneNotas) {
        cur.graded += 1;
        // Proyección con el promedio actual (no la final con ceros).
        if (r.riesgo.notaActual < 3) cur.failed += 1;
      }
      if (r.riesgo.nivel !== 'BAJO') cur.riesgo = true;
      porEstudiante.set(r.studentId, cur);
    }
    const alumnos = [...porEstudiante.values()];
    // Aprobado: tiene notas y ninguna materia perdida. Reprobado: al menos una perdida.
    const approvedStudents = alumnos.filter(s => s.graded > 0 && s.failed === 0).length;
    const failedStudents = alumnos.filter(s => s.failed > 0).length;
    const riskStudents = alumnos.filter(s => s.riesgo).length;

    // Materias críticas: promedio final < 3.0.
    const porMateria = new Map<string, { suma: number; n: number }>();
    for (const r of conNotas) {
      const cur = porMateria.get(r.subjectId) ?? { suma: 0, n: 0 };
      cur.suma += r.riesgo.notaActual;
      cur.n += 1;
      porMateria.set(r.subjectId, cur);
    }
    const criticalSubjects = [...porMateria.values()].filter(m => m.suma / m.n < 3).length;
    const missedClasses = records.reduce((s, r) => s + r.riesgo.clasesAusente, 0);

    res.json({
      ok: true,
      summary: {
        totalStudents,
        totalSubjects,
        averageGrade,
        averageAttendance,
        approvedStudents,
        failedStudents,
        riskStudents,
        criticalSubjects,
        missedClasses,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Anota qué se hizo con un estudiante en riesgo.
 *
 * Convierte el tablero en un seguimiento: sin esto el docente no tenía dónde
 * dejar constancia de que ya había hablado con alguien, y la lista repetía los
 * mismos nombres cada semana sin distinguir el caso nuevo del ya atendido.
 *
 * Escribe sobre el mismo documento que usa la realimentación del modelo —un
 * caso por (estudiante, materia, periodo)— porque es el mismo caso: qué predijo
 * el sistema, qué hizo el docente y cómo terminó. Separarlo en dos colecciones
 * obligaría a cruzarlas para responder «¿funcionó lo que hicimos?».
 */
analyticsRouter.patch('/risks/intervencion', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const body = z.object({
      studentId: z.string(),
      subjectId: z.string(),
      period: z.string().min(4),
      estado: z.enum(['PENDIENTE', 'CONTACTADO', 'CITA_ACORDADA', 'NO_RESPONDE', 'RESUELTO']),
      nota: z.string().max(500).default(''),
    }).parse(req.body);

    // Un docente solo anota sobre sus propios estudiantes y materias. Sin esta
    // comprobación, el seguimiento sería una vía para escribir en el expediente
    // de un estudiante ajeno.
    if (!(await exigirAlcance(req, body.studentId, body.subjectId))) {
      return res.status(403).json({ ok: false, message: 'Fuera de tu alcance' });
    }

    const item = await anotarIntervencion({
      ...body,
      actorId: req.user?.id,
      esDocente: req.user?.role === 'PROFESSOR',
    });

    emitToUser(String(req.user?.id), 'sync:update', {
      entity: 'risk',
      action: 'update',
      id: String(item?._id ?? body.studentId),
    });

    res.json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

// ── Seguimiento: episodios de acompañamiento ────────────────────────────────

/**
 * Si el caso (estudiante, materia) es de quien llama: del docente por matrícula,
 * de coordinación y secretaría por programa. Sin la segunda mitad, coordinación
 * leía y escribía el seguimiento de estudiantes de otra universidad.
 */
async function exigirAlcance(req: any, studentId: string, subjectId: string): Promise<boolean> {
  if (req.alcance && !req.alcance.total) {
    return dentroDelAlcanceDePrograma(req.alcance, 'subjectIds', subjectId)
      && dentroDelAlcanceDePrograma(req.alcance, 'studentIds', studentId);
  }
  if (req.user?.role !== 'PROFESSOR') return true;
  const scope = await getProfessorScope(req.user.id);
  return scope.studentIds.includes(studentId) && scope.subjectIds.includes(subjectId);
}

/**
 * Episodios de seguimiento de un caso, más lo que el cliente necesita para
 * decidir: si alguno terminó NEGADO (para advertir antes de abrir otro), el
 * nivel actual y el progreso del episodio abierto respecto a su apertura.
 */
analyticsRouter.get('/risks/seguimientos', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const query = z.object({
      studentId: z.string().min(1),
      subjectId: z.string().min(1),
      period: z.string().min(4),
    }).parse(req.query);

    if (!(await exigirAlcance(req, query.studentId, query.subjectId))) {
      return res.status(403).json({ ok: false, message: 'Fuera de tu alcance' });
    }

    const detalle = await seguimientosDelCaso(query, req.user?.role === 'PROFESSOR' ? req.user.id : undefined);
    res.json({ ok: true, ...detalle });
  } catch (err) {
    next(err);
  }
});

/**
 * Abre un episodio de seguimiento: qué se va a hacer con el estudiante.
 *
 * La advertencia de «ya estuvo en acompañamiento y fue negado» la muestra el
 * cliente con el `huboNegado` del GET; aquí no se bloquea nada — reintentar es
 * legítimo, solo tiene que ser una decisión informada.
 */
analyticsRouter.post('/risks/seguimientos', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const body = z.object({
      studentId: z.string().min(1),
      subjectId: z.string().min(1),
      period: z.string().min(4),
      accion: z.enum(['LLAMADA', 'TUTORIA', 'CHARLA', 'OTRA']),
      nota: z.string().max(500).default(''),
    }).parse(req.body);

    if (!(await exigirAlcance(req, body.studentId, body.subjectId))) {
      return res.status(403).json({ ok: false, message: 'Fuera de tu alcance' });
    }

    // Un episodio abierto a la vez: el recordatorio y el progreso hablan de
    // «el seguimiento» de este caso, y con dos abiertos ninguno sabría cuál.
    if (await haySeguimientoEnCurso(body)) {
      return res.status(409).json({
        ok: false,
        message: 'Ya hay un seguimiento en curso para este estudiante en esta materia. Ciérralo antes de abrir otro.',
      });
    }

    const item = await abrirSeguimiento({
      ...body,
      actorId: req.user?.id,
      esDocente: req.user?.role === 'PROFESSOR',
    });

    emitToUser(String(req.user?.id), 'sync:update', { entity: 'risk', action: 'update', id: String(item._id) });
    res.status(201).json({ ok: true, item: item.seguimientos[item.seguimientos.length - 1] });
  } catch (err) {
    next(err);
  }
});

/**
 * Cierra un episodio con su resultado: BIEN (hubo charla o solución) o NEGADO
 * (el estudiante no aceptó el acompañamiento). El nivel al cierre lo mide el
 * servidor y con él queda dicho si el riesgo mejoró, siguió igual o empeoró.
 */
analyticsRouter.patch('/risks/seguimientos/:id', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const body = z.object({
      resultado: z.enum(['BIEN', 'NEGADO']),
      nota: z.string().max(500).default(''),
    }).parse(req.body);

    const caso = await buscarCasoPorSeguimiento(String(req.params.id));
    if (!caso) return res.status(404).json({ ok: false, message: 'Seguimiento no encontrado' });

    if (!(await exigirAlcance(req, String(caso.studentId), String(caso.subjectId)))) {
      return res.status(403).json({ ok: false, message: 'Fuera de tu alcance' });
    }

    const cierre = await cerrarSeguimiento(
      caso,
      String(req.params.id),
      body,
      req.user?.role === 'PROFESSOR' ? req.user.id : undefined,
    );
    if (cierre.estado === 'no-encontrado') {
      return res.status(404).json({ ok: false, message: 'Seguimiento no encontrado' });
    }
    if (cierre.estado === 'ya-cerrado') {
      return res.status(409).json({ ok: false, message: 'Este seguimiento ya está cerrado.' });
    }

    emitToUser(String(req.user?.id), 'sync:update', { entity: 'risk', action: 'update', id: String(caso._id) });
    res.json({ ok: true, item: cierre.episodio, progreso: cierre.progreso });
  } catch (err) {
    next(err);
  }
});


analyticsRouter.get('/risks', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const { period } = consultaDePeriodo.parse(req.query);
    const filter = await scopedFilter(req);
    // Un solo semestre, acotado en la agregación: el vigente o, si aún no tiene
    // datos, el más reciente que sí tenga.
    const records = await registrosDelPeriodo(filter, period);

    // Cortes completos por debajo de 3.0: la misma regla que la alerta
    // temprana. Un estudiante con uno entra en la lista aunque su riesgo esté
    // en BAJO, porque es a esta lista adonde lleva el aviso y desde aquí se
    // abre el seguimiento.
    const cortesBajosDe = (r: AcademicRecord) => cortesEnAlerta(r.cortes, r.cortesCompletos);

    // Un registro por estudiante: el peor riesgo entre sus materias que piden atención.
    const peor = new Map<string, AcademicRecord>();
    for (const r of records) {
      if (r.riesgo.nivel === 'BAJO' && cortesBajosDe(r).length === 0) continue;
      const prev = peor.get(r.studentId);
      if (!prev || r.riesgo.puntaje > prev.riesgo.puntaje) peor.set(r.studentId, r);
    }

    const enRiesgo = [...peor.values()]
      .sort((a, b) => b.riesgo.puntaje - a.riesgo.puntaje)
      .slice(0, 50);

    /*
     * Seguimiento ya anotado sobre cada caso. Va en la misma respuesta para que
     * la lista distinga "aún no lo he mirado" de "llevo un mes detrás": sin eso
     * el tablero informaba lo mismo cada semana y no había forma de saber cuál
     * ya estaba atendido.
     */
    const seguimientos = await seguimientosAnotados(enRiesgo.map(r => r.studentId));

    const porCaso = new Map(
      seguimientos.map(s => [`${String(s.studentId)}|${String(s.subjectId)}`, s])
    );

    const items = enRiesgo.map(r => {
      const seguimiento = porCaso.get(`${r.studentId}|${r.subjectId}`);
      return {
        studentId: r.studentId,
        code: r.code,
        fullName: r.fullName,
        subjectId: r.subjectId,
        notaFinal: r.notaFinal,
        attendanceRate: r.riesgo.porcentajeAsistencia,
        missed: r.riesgo.clasesAusente,
        riskScore: r.riesgo.puntaje,
        level: r.riesgo.nivel === 'ALTO' ? 'HIGH' : r.riesgo.nivel === 'MEDIO' ? 'MEDIUM' : 'LOW',
        motivos: r.riesgo.motivos,
        cortesBajos: cortesBajosDe(r),
        interventionStatus: seguimiento?.interventionStatus ?? 'PENDIENTE',
        interventionNote: seguimiento?.interventionNote ?? '',
        interventionAt: seguimiento?.interventionAt ?? null,
      };
    });

    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
});
