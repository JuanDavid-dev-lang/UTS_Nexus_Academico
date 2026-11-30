import { Router } from 'express';
import { z } from 'zod';
import { exigirPeriodoAbierto } from '../../shared/period-guard.js';
import * as campo from '../../shared/validation.js';
import { identificar, requireRole } from '../../middlewares/auth.js';
import { auditChange } from '../../shared/audit.js';
import { emitToUser } from '../../shared/socket.js';
import { getProfessorScope, getEnrolledStudentIds } from '../../shared/professor-scope.js';
import { filtroDeListado } from '../../domains/scope/professor-scope.js';
import { acotarPorAlcance, dentroDelAlcanceDePrograma } from '../../domains/scope/program-scope.js';
import {
  calcularNotaFinal,
  resumirGrupo,
  corteDisponible,
  type NotaComponente,
  type CorteNumero,
  type ComponenteTipo,
} from '../../domains/grading/grading.service.js';
import { resolverPeso } from '../../domains/grading/plantilla-notas.js';
import { estructuraDeEstudiante, estructuraDelCorte } from './grade-templates.service.js';
import {
  actualizarNota,
  buscarNotaPorId,
  buscarNotaViva,
  darDeBajaNota,
  estaMatriculadoEnMateria,
  guardarNota,
  identidadDeEstudiantes,
  listarNotas,
  matriculasParaPendientes,
  notasParaConsolidado,
  notasPreviasDelEstudiante,
  notasYMateriasParaPendientes,
} from './grade.service.js';

export const gradeRouter = Router();
gradeRouter.use(identificar);

const componenteEnum = z.enum(['TRABAJOS', 'PARCIALES', 'AUTOEVALUACION']);
const corteEnum = z.union([z.literal(1), z.literal(2), z.literal(3)]);

/**
 * Convierte documentos Nota en entradas para el motor de calificación.
 *
 * Arrastra `_id` y `label` además del puntaje: el motor no los necesita para
 * calcular, pero son lo que permite que el consolidado devuelva de qué notas
 * salió cada promedio y que el docente pueda corregir la que está mal sin
 * buscarla en otra pantalla.
 */
function aNotasComponente(
  docs: Array<{
    _id?: unknown;
    corte?: number;
    componentType?: string;
    score?: number;
    label?: string;
    weight?: number | null;
  }>
): NotaComponente[] {
  return docs
    .filter(d => (d.corte === 1 || d.corte === 2 || d.corte === 3) && !!d.componentType)
    .map(d => ({
      corte: d.corte as CorteNumero,
      tipo: d.componentType as ComponenteTipo,
      score: Number(d.score ?? 0),
      ...(d._id ? { id: String(d._id) } : {}),
      ...(d.label ? { label: d.label } : {}),
      ...(typeof d.weight === 'number' ? { weight: d.weight } : {}),
    }));
}

/** Peso relativo de una nota dentro de su componente. Ver `pesoDeNota`. */
const pesoSchema = z.number().min(0.01).max(1000);

// Listado plano de notas (scoped a profesor o al propio estudiante).
gradeRouter.get('/', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR', 'STUDENT'), async (req, res, next) => {
  try {
    // Una sola función para el acotado por rol, compartida con asistencia: el
    // ámbito del rol se aplica DESPUÉS de lo que pide la URL. Escrito al revés
    // —como estaba aquí— un estudiante recuperaba las notas de otro pasando
    // `?studentId=` y la respuesta era un 200 con una lista impecable.
    const filter = filtroDeListado(req.query, req.user, {}, req.alcance);
    const pagina = campo.paginacionCon(1000).parse(req.query);
    const { skip, limit } = campo.saltoYTope(pagina);
    const [items, total] = await listarNotas(filter, { skip, limit });
    res.json(campo.respuestaPaginada(items, total, pagina));
  } catch (err) {
    next(err);
  }
});

/**
 * Notas consolidadas: aplica el motor 30/60/10 + cortes 33/33/34 y devuelve la
 * nota final por estudiante. ÚNICA fuente de verdad para clientes y reportes.
 */
gradeRouter.get('/consolidado', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR', 'STUDENT'), async (req, res, next) => {
  try {
    const query = z.object({
      period: z.string().min(4),
      subjectId: z.string().optional(),
      groupId: z.string().optional(),
      studentId: z.string().optional(),
    }).parse(req.query);

    // El consolidado no arma su filtro a mano: usa el mismo acotado que el
    // listado. Cuando lo armaba aparte, el alcance por programa habría tenido
    // que replicarse aquí — y la copia que se olvida es la que devuelve el
    // consolidado de otra carrera con un 200.
    //
    // El grupo **no** filtra por `Nota.groupId`: casi todas las notas se
    // capturan por materia y lo llevan vacío, así que filtrar por ese campo
    // escondía las notas de todo el grupo. El grupo decide *quiénes* —su
    // matrícula— y de ellos se toman todas sus notas de la materia.
    const filter = filtroDeListado(
      { subjectId: query.subjectId, studentId: query.studentId },
      req.user,
      { period: query.period },
      req.alcance,
    );

    // La matrícula del grupo se pide una vez y sirve para las dos cosas: acotar
    // las notas (en la consulta, no después en memoria) y completar la lista
    // con quien aún no tiene notas.
    const matriculaDelGrupo = query.groupId
      ? await getEnrolledStudentIds({
          subjectId: query.subjectId,
          groupId: query.groupId,
          period: query.period,
          professorId: req.user?.role === 'PROFESSOR' ? req.user.id : undefined,
        })
      : null;
    const grades = await notasParaConsolidado(filter, matriculaDelGrupo);

    // Agrupar por estudiante.
    const porEstudiante = new Map<string, typeof grades>();
    for (const grade of grades) {
      const key = String(grade.studentId);
      if (!porEstudiante.has(key)) porEstudiante.set(key, []);
      porEstudiante.get(key)!.push(grade);
    }

    const studentIds = [...porEstudiante.keys()];
    // La lista matriculada (con quien aún no tiene notas) solo dentro del
    // alcance: sin esto, pedir una materia ajena devolvía las notas vacías
    // —bien— y además nombre y cédula de todo el curso. Un estudiante no la
    // recibe nunca: sus compañeros no son asunto suyo.
    const materiaEnAlcance = !query.subjectId || !req.alcance
      || dentroDelAlcanceDePrograma(req.alcance, 'subjectIds', query.subjectId);
    const grupoEnAlcance = !query.groupId || !req.alcance
      || dentroDelAlcanceDePrograma(req.alcance, 'groupIds', query.groupId);
    if ((query.subjectId || query.groupId) && req.user?.role !== 'STUDENT' && materiaEnAlcance && grupoEnAlcance) {
      const isProfessor = req.user?.role === 'PROFESSOR';
      const enrolled = matriculaDelGrupo ?? await getEnrolledStudentIds({
        subjectId: query.subjectId,
        groupId: query.groupId,
        period: query.period,
        professorId: isProfessor ? req.user!.id : undefined,
      });
      for (const id of enrolled) {
        if (!porEstudiante.has(id)) {
          studentIds.push(id);
        }
      }
    }

    const students = await identidadDeEstudiantes(studentIds);
    const studentMap = new Map(students.map(s => [String(s._id), s]));

    const items = studentIds
      .map(id => {
        const notasEstudiante = porEstudiante.get(id) ?? [];
        const resumen = calcularNotaFinal(aNotasComponente(notasEstudiante));
        const student = studentMap.get(id);
        return {
          studentId: id,
          code: student?.code ?? '',
          fullName: student?.fullName ?? '',
          ...resumen,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    // Las cifras de cabecera van calculadas: los dos clientes las sacaban
    // cada uno a su manera y daban dos promedios distintos del mismo grupo.
    res.json({ ok: true, period: query.period, items, resumen: resumirGrupo(items) });
  } catch (err) {
    next(err);
  }
});

/**
 * Qué falta por calificar, por materia y corte.
 *
 * El motor ya distinguía «0.0» de «sin calificar» —`calcularPromedioParcial`
 * renormaliza sobre los cortes con nota justamente para eso— pero esa
 * información se usaba solo para no dar falsos positivos de riesgo y después se
 * tiraba. Un docente no persigue promedios: persigue el cierre de corte, y la
 * pregunta que se hace en esa semana es «¿qué me falta?».
 *
 * Se cuenta sobre los MATRICULADOS, no sobre quienes ya tienen alguna nota: un
 * estudiante sin ninguna nota es precisamente el que no puede faltar de esta
 * lista, y contar sobre las notas existentes lo haría invisible.
 */
gradeRouter.get('/pendientes', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const query = z.object({
      period: z.string().min(4),
      subjectId: z.string().optional(),
    }).parse(req.query);

    let matriculaFiltro: Record<string, unknown> = {
      deletedAt: null,
      period: query.period,
      enrollmentStatus: 'ACTIVE',
    };
    if (query.subjectId) matriculaFiltro.subjectId = query.subjectId;
    if (req.user?.role === 'PROFESSOR') matriculaFiltro.professorId = req.user.id;
    // Lo que falta por calificar, acotado a las carreras a cargo: sin esto,
    // coordinacion veia el pendiente de la institucion entera y ninguna de esas
    // materias era suya.
    if (req.alcance && !req.alcance.total) {
      matriculaFiltro = acotarPorAlcance(matriculaFiltro, 'subjectId', req.alcance.subjectIds);
    }

    const matriculas = await matriculasParaPendientes(matriculaFiltro);

    if (!matriculas.length) {
      return res.json({ ok: true, period: query.period, items: [] });
    }

    const subjectIds = [...new Set(matriculas.map(m => String(m.subjectId)))];

    const notasFiltro: Record<string, unknown> = {
      deletedAt: null,
      period: query.period,
      subjectId: { $in: subjectIds },
    };
    if (req.user?.role === 'PROFESSOR') notasFiltro.teacherId = req.user.id;

    const [notas, materias] = await notasYMateriasParaPendientes(notasFiltro, subjectIds);

    const nombrePorMateria = new Map(materias.map(m => [String(m._id), m]));

    // Clave (materia|estudiante|corte|componente) -> ya tiene al menos una nota.
    const calificado = new Set(
      notas.map(n => `${String(n.subjectId)}|${String(n.studentId)}|${n.corte}|${n.componentType}`)
    );

    const estudiantesPorMateria = new Map<string, Set<string>>();
    for (const matricula of matriculas) {
      const clave = String(matricula.subjectId);
      if (!estudiantesPorMateria.has(clave)) estudiantesPorMateria.set(clave, new Set());
      estudiantesPorMateria.get(clave)!.add(String(matricula.studentId));
    }

    const componentes: ComponenteTipo[] = ['TRABAJOS', 'PARCIALES', 'AUTOEVALUACION'];
    const cortes: CorteNumero[] = [1, 2, 3];

    const items = subjectIds
      .map(subjectId => {
        const estudiantes = [...(estudiantesPorMateria.get(subjectId) ?? [])];
        const materia = nombrePorMateria.get(subjectId);

        const detalle = cortes.map(corte => {
          const porComponente = componentes.map(tipo => {
            const faltan = estudiantes.filter(
              studentId => !calificado.has(`${subjectId}|${studentId}|${corte}|${tipo}`)
            ).length;
            return { componente: tipo, faltan, total: estudiantes.length };
          });
          return {
            corte,
            faltan: porComponente.reduce((sum, c) => sum + c.faltan, 0),
            componentes: porComponente,
          };
        });

        return {
          subjectId,
          name: materia?.name ?? 'Materia',
          code: materia?.code ?? '',
          matriculados: estudiantes.length,
          faltan: detalle.reduce((sum, c) => sum + c.faltan, 0),
          cortes: detalle,
        };
      })
      // Primero la materia con más trabajo pendiente: es por donde hay que empezar.
      .sort((a, b) => b.faltan - a.faltan || a.name.localeCompare(b.name));

    res.json({ ok: true, period: query.period, items });
  } catch (err) {
    next(err);
  }
});

// Captura de una nota atómica (componente dentro de un corte).
gradeRouter.post('/', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      studentId: z.string(),
      subjectId: z.string(),
      groupId: z.string().optional(),
      teacherId: z.string(),
      corte: corteEnum,
      componentType: componenteEnum,
      label: z.string().min(1).default('Nota'),
      score: z.number().min(0).max(5),
      maxScore: z.number().positive().default(5),
      period: z.string().min(4),
      // Opcional: sin él se toma el de la plantilla aplicada al grupo, y sin
      // plantilla vale 1 (promedio simple de siempre).
      weight: pesoSchema.optional(),
      // Cuándo se capturó en el equipo si la escritura llegó diferida. Solo se
      // audita; no decide conflictos.
      capturadoEn: campo.campoCapturadoEn,
    }).parse(req.body);
    const { capturadoEn, ...datos } = body;

    // Un periodo cerrado ya tiene fotografía oficial: admitir una nota más la
    // desmentiría sin que nadie se enterara. 409, no 500.
    await exigirPeriodoAbierto(body.period, 'grade');

    if (req.user?.role === 'PROFESSOR') {
      const scope = await getProfessorScope(req.user.id);
      if (body.teacherId !== req.user.id) return res.status(403).json({ ok: false, message: 'Forbidden' });
      if (!scope.subjectIds.includes(body.subjectId)) return res.status(403).json({ ok: false, message: 'Subject not assigned' });
      if (!scope.studentIds.includes(body.studentId)) return res.status(403).json({ ok: false, message: 'Student not assigned' });
      if (body.groupId && !scope.groupIds.includes(body.groupId)) return res.status(403).json({ ok: false, message: 'Group not assigned' });

      // Verificar que el estudiante esté formalmente matriculado en esta materia concreta
      const matriculado = await estaMatriculadoEnMateria(body);
      if (!matriculado) {
        return res.status(403).json({ ok: false, message: 'El estudiante no está matriculado en esta materia.' });
      }
    }

    const key = {
      studentId: body.studentId,
      subjectId: body.subjectId,
      period: body.period,
      corte: body.corte,
      componentType: body.componentType,
      label: body.label,
    };
    const before = await buscarNotaViva(key);

    // Los cortes se capturan en orden: el 2 exige el 1 completo y el 3 el 2.
    // Solo para notas NUEVAS: corregir una que ya existe no abre ningún corte,
    // y bloquearla dejaría un error inarreglable si el corte anterior perdió
    // una nota después. La importación masiva va por /bulk y queda exenta.
    if (!before && body.corte > 1) {
      const previas = await notasPreviasDelEstudiante(body.studentId, body.subjectId, body.period);
      const gate = corteDisponible(aNotasComponente(previas), body.corte as CorteNumero);
      if (!gate.disponible) {
        return res.status(409).json({ ok: false, codigo: 'CORTE_BLOQUEADO', message: gate.motivo });
      }
    }

    // El peso lo decide el dominio: el explícito manda, después la plantilla
    // aplicada al grupo del estudiante, y si no hay nada, 1. Se resuelve aquí
    // y no en el cliente para que el móvil —que no pide peso— quede igual de
    // bien ponderado que el escritorio.
    const estructura = await estructuraDeEstudiante({
      subjectId: body.subjectId,
      studentId: body.studentId,
      groupId: body.groupId,
      period: body.period,
    });
    const weight = resolverPeso(
      body.weight,
      estructuraDelCorte(estructura, body.corte as CorteNumero),
      body.componentType,
      body.label,
    );

    const item = await guardarNota(key, { ...datos, weight });
    await auditChange({
      actorId: req.user?.id,
      action: before ? 'UPDATE' : 'CREATE',
      entity: 'Nota',
      entityId: item.id,
      before,
      after: item.toObject(),
      capturadoEn,
    });
    emitToUser(String(item.teacherId), 'sync:update', { entity: 'grade', action: 'create', id: item.id });
    res.status(201).json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

gradeRouter.patch('/:id', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const body = z.object({
      score: z.number().min(0).max(5).optional(),
      label: z.string().min(1).optional(),
      weight: pesoSchema.optional(),
    }).parse(req.body);
    const before = await buscarNotaPorId(String(req.params.id));
    if (req.user?.role === 'PROFESSOR' && before?.teacherId && String(before.teacherId) !== req.user.id) {
      return res.status(403).json({ ok: false, message: 'Forbidden' });
    }
    if (before?.period) await exigirPeriodoAbierto(String(before.period), 'grade');
    const item = await actualizarNota(String(req.params.id), body);
    if (!item) return res.status(404).json({ ok: false, message: 'Not found' });
    await auditChange({ actorId: req.user?.id, action: 'UPDATE', entity: 'Nota', entityId: item.id, before, after: item.toObject() });
    emitToUser(String(item.teacherId), 'sync:update', { entity: 'grade', action: 'update', id: item.id });
    res.json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

gradeRouter.delete('/:id', requireRole('ADMIN', 'PROFESSOR'), async (req, res, next) => {
  try {
    const before = await buscarNotaPorId(String(req.params.id));
    if (req.user?.role === 'PROFESSOR' && before?.teacherId && String(before.teacherId) !== req.user.id) {
      return res.status(403).json({ ok: false, message: 'Forbidden' });
    }
    if (before?.period) await exigirPeriodoAbierto(String(before.period), 'grade');
    const item = await darDeBajaNota(String(req.params.id));
    if (!item) return res.status(404).json({ ok: false, message: 'Not found' });
    await auditChange({ actorId: req.user?.id, action: 'DELETE', entity: 'Nota', entityId: item.id, before });
    emitToUser(String(item.teacherId), 'sync:update', { entity: 'grade', action: 'delete', id: item.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
