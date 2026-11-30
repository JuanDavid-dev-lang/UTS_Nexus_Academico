import { Schema, model } from 'mongoose';
import { baseFields } from './base.js';

/**
 * Matrícula: ata un estudiante (identidad global por cédula) a un grupo/materia
 * en un periodo concreto. Es la relación de propiedad real:
 *
 *   Profesor → Materia → Grupo → Matrícula → Estudiante
 *
 * El scoping por profesor y "cada grupo tiene sus estudiantes propios" se derivan
 * de esta colección. Reemplaza a los arreglos `studentIds[]` en Materia/Grupo.
 */
const schema = new Schema(
  {
    ...baseFields,
    studentId: { type: Schema.Types.ObjectId, ref: 'Estudiante', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Grupo', required: true, index: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Materia', required: true, index: true },
    professorId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    period: { type: String, required: true, index: true },
    enrollmentStatus: {
      type: String,
      enum: ['ACTIVE', 'WITHDRAWN', 'FINISHED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);

// Un estudiante no puede estar matriculado dos veces en el mismo grupo/periodo.
schema.index({ studentId: 1, groupId: 1, period: 1 }, { unique: true });

// Índices compuestos para las consultas de cada pantalla: casi todas filtran
// por docente o materia *y* periodo. Con solo los índices de un campo, Mongo
// elegía uno y recorría todos los semestres de ese docente para quedarse con
// el actual. No son únicos, así que `autoIndex` los crea al arrancar sin
// riesgo de conflicto con datos existentes.
schema.index({ professorId: 1, period: 1 });
schema.index({ subjectId: 1, period: 1 });
schema.index({ groupId: 1, period: 1 });

export const EnrollmentModel = model('Matricula', schema, 'matriculas');
