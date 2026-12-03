import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/auth/permisos.dart';
import '../../core/data/models.dart';
import '../../core/data/providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/compact.dart';
import 'agregar_estudiantes_sheet.dart';

/// Abre la hoja de una materia: sus cifras y todo lo que se hace con ella.
///
/// Es la misma idea que el panel de la materia del escritorio. Las cifras son
/// las del consolidado del servidor (`resumen`); aquí no se calcula nada.
Future<void> mostrarPanelDeMateria(BuildContext context, Subject subject) {
  return showCompactSheet<void>(
    context: context,
    titulo: subject.name,
    // Guion que no parte línea: «2026-1» se cortaba en dos renglones.
    subtitulo:
        '${subject.code} · ${subject.credits} créditos · '
        'Periodo ${subject.period.replaceAll('-', '‑')}',
    constructor: (_) => PanelDeMateria(subject: subject),
  );
}

class PanelDeMateria extends ConsumerWidget {
  final Subject subject;
  const PanelDeMateria({super.key, required this.subject});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rol = ref.watch(authControllerProvider.select((s) => s.user?.role));
    final consolidado = ref.watch(consolidatedProvider(subject.id));
    final grupos = ref.watch(groupsProvider);

    final resumen = consolidado.valueOrNull?.resumen;
    final numeroDeGrupos = grupos.valueOrNull
        ?.where((g) => g.subjectId == subject.id)
        .length;

    /// Cierra la hoja y abre la pantalla con esta materia ya elegida.
    void abrirConMateria(String ruta) {
      ref.read(periodoElegidoProvider.notifier).state = subject.period;
      ref.read(materiaPedidaProvider.notifier).state = (
        destino: ruta,
        materia: subject.id,
      );
      Navigator.of(context).pop();
      context.go(ruta);
    }

    void abrir(String ruta) {
      Navigator.of(context).pop();
      context.go(ruta);
    }

    final herramientas = <_Herramienta>[
      _Herramienta(
        titulo: 'Pasar lista',
        detalle: 'Asistencia del día, a mano o con foto',
        icono: Icons.fact_check_outlined,
        alTocar: () => abrirConMateria('/attendance'),
      ),
      _Herramienta(
        titulo: 'Notas',
        detalle: 'Planilla por cortes y componentes',
        icono: Icons.school_outlined,
        alTocar: () => abrirConMateria('/grades'),
      ),
      _Herramienta(
        titulo: 'Estudiantes',
        detalle: 'La lista de la materia, con su riesgo',
        icono: Icons.people_alt_outlined,
        alTocar: () => abrir('/subjects/${subject.id}'),
      ),
      // Matricular es escribir: secretaría solo consulta.
      if (!esSoloLectura(rol))
        _Herramienta(
          titulo: 'Agregar estudiantes',
          detalle: 'Buscar, pegar una lista o leer un archivo',
          icono: Icons.person_add_alt_1_outlined,
          alTocar: () {
            Navigator.of(context).pop();
            mostrarAgregarEstudiantes(
              context,
              subjectId: subject.id,
              period: subject.period,
              codigoMateria: subject.code,
              nombreMateria: subject.name,
            );
          },
        ),
      _Herramienta(
        titulo: 'Actividades',
        detalle: 'Talleres, entregas y parciales',
        icono: Icons.assignment_outlined,
        alTocar: () => abrir('/actividades'),
      ),
      _Herramienta(
        titulo: 'Agenda',
        detalle: 'Horario de clases y eventos',
        icono: Icons.event_outlined,
        alTocar: () => abrir('/agenda'),
      ),
      _Herramienta(
        titulo: 'Reportes',
        detalle: 'Consolidado en PDF o Excel',
        icono: Icons.description_outlined,
        alTocar: () => abrir('/reports'),
      ),
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.page,
        0,
        AppSpacing.page,
        AppSpacing.page,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Cifras(
            estudiantes: resumen?.estudiantes,
            grupos: numeroDeGrupos,
            promedio: resumen?.promedio,
            aprobados: resumen?.aprobados,
            reprobados: resumen?.reprobados,
          ),
          const SizedBox(height: AppSpacing.gap),
          for (final h in herramientas) ...[
            _FilaHerramienta(herramienta: h),
            const SizedBox(height: AppSpacing.gapSm),
          ],
        ],
      ),
    );
  }
}

class _Herramienta {
  final String titulo;
  final String detalle;
  final IconData icono;
  final VoidCallback alTocar;
  const _Herramienta({
    required this.titulo,
    required this.detalle,
    required this.icono,
    required this.alTocar,
  });
}

class _Cifras extends StatelessWidget {
  final int? estudiantes;
  final int? grupos;
  final double? promedio;
  final int? aprobados;
  final int? reprobados;

  const _Cifras({
    required this.estudiantes,
    required this.grupos,
    required this.promedio,
    required this.aprobados,
    required this.reprobados,
  });

  @override
  Widget build(BuildContext context) {
    String n(int? v) => v == null ? '—' : '$v';
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: CompactStat(
                etiqueta: 'Estudiantes',
                valor: n(estudiantes),
              ),
            ),
            const SizedBox(width: AppSpacing.gapSm),
            Expanded(
              child: CompactStat(etiqueta: 'Grupos', valor: n(grupos)),
            ),
            const SizedBox(width: AppSpacing.gapSm),
            Expanded(
              child: CompactStat(
                etiqueta: 'Promedio',
                valor: promedio == null ? '—' : promedio!.toStringAsFixed(2),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.gapSm),
        Row(
          children: [
            Expanded(
              child: CompactStat(
                etiqueta: 'Aprobados',
                valor: n(aprobados),
                tono: (aprobados ?? 0) > 0 ? SemanticKind.success : null,
              ),
            ),
            const SizedBox(width: AppSpacing.gapSm),
            Expanded(
              child: CompactStat(
                etiqueta: 'Reprobados',
                valor: n(reprobados),
                tono: (reprobados ?? 0) > 0 ? SemanticKind.danger : null,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _FilaHerramienta extends StatelessWidget {
  final _Herramienta herramienta;
  const _FilaHerramienta({required this.herramienta});

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Material(
      color: palette.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
        side: BorderSide(color: palette.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: herramienta.alTocar,
        child: ConstrainedBox(
          // 56 dp: el objetivo táctil va holgado por encima de los 48.
          constraints: const BoxConstraints(minHeight: AppSpacing.rowHeight),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.gap,
              vertical: AppSpacing.gapSm,
            ),
            child: Row(
              children: [
                Icon(herramienta.icono, color: palette.primary, size: 22),
                const SizedBox(width: AppSpacing.gap),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        herramienta.titulo,
                        style: AppType.bodyStrong.copyWith(color: palette.text),
                      ),
                      Text(
                        herramienta.detalle,
                        style: AppType.caption.copyWith(color: palette.muted),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: palette.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
