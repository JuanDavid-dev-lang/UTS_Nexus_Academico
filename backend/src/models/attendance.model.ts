import { Schema, model } from 'mongoose';
import { baseFields } from './base.js';
import { MOTIVOS_EXCUSA } from '../domains/attendance/excusa.js';

const schema = new Schema(
  {
    ...baseFields,
    studentId: { type: Schema.Types.ObjectId, ref: 'Estudiante', required: true, index: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Materia', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Grupo', default: null, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    period: { type: String, default: '2026-1', index: true },
    date: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, default: 90 },
    present: { type: Boolean, default: true },
    /**
     * Minutos de retraso sobre el inicio de la clase. `0` = llegó a tiempo.
     *
     * Es opcional y con valor por defecto para que los registros anteriores
     * sigan siendo válidos: sin este campo no había forma de distinguir «llegó
     * tarde» de «vino», y un patrón de tardanzas repetidas no se puede detectar
     * a partir de un booleano. **No se infiere**: una planilla escaneada o una
     * lista pegada no traen la hora de llegada, así que lo que no se capturó a
     * mano se queda en 0 en vez de inventarse un retraso que nadie observó.
     */
    lateMinutes: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    /**
     * De dónde salió la marca: pasando lista a mano, de una planilla
     * fotografiada o de un QR escaneado en UniPlanner.
     *
     * Con valor por defecto para que lo anterior siga siendo válido. Sirve
     * cuando alguien reclama una falta: no es lo mismo una marca que el docente
     * puso mirando el salón que una que llegó sola desde un teléfono.
     */
    origen: { type: String, enum: ['MANUAL', 'PLANILLA', 'QR'], default: 'MANUAL' },
    /**
     * Excusa de una falta (`domains/attendance/excusa.ts`). La pone el docente
     * o coordinación al recibir el soporte; con ella la falta deja de contar en
     * el porcentaje, el cupo de faltas, el riesgo y los patrones. `null` = sin
     * excusa. Las escrituras de la lista no la tocan: volver a pasar lista no
     * borra una justificación ya registrada.
     */
    excusa: {
      type: new Schema(
        {
          motivo: { type: String, enum: MOTIVOS_EXCUSA, required: true },
          detalle: { type: String, default: '' },
          registradaPor: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
          registradaEn: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true }
);

schema.index({ studentId: 1, subjectId: 1, date: 1 }, { unique: true });

// Índices compuestos para las consultas de cada pantalla: casi todas filtran
// por docente o materia *y* periodo. Con solo los índices de un campo, Mongo
// elegía uno y recorría todos los semestres de ese docente para quedarse con
// el actual. No son únicos, así que `autoIndex` los crea al arrancar sin
// riesgo de conflicto con datos existentes.
schema.index({ teacherId: 1, period: 1 });
schema.index({ subjectId: 1, period: 1, date: -1 });

export const AttendanceModel = model('Asistencia', schema, 'asistencias');
