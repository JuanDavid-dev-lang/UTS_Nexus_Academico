import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../ui_kit.dart';

// ── Indicadores numéricos ───────────────────────────────────────────────────

/// Cómo se lee un número académico.
///
/// El umbral NO se decide aquí: el backend ya dice si algo está aprobado o en
/// riesgo, y este enum solo elige el par (texto, fondo). Poner el 3.0 en el
/// cliente sería una segunda regla de aprobación compitiendo con
/// `domains/grading`.
enum IndicatorKind { nota, asistencia, neutro }

/// Cifra destacada de una fila: la nota, el porcentaje de asistencia.
class MetricChip extends StatelessWidget {
  final String valor;

  /// Significado, resuelto por quien tiene el dato del backend.
  final SemanticKind? tono;

  /// Etiqueta corta encima de la cifra («Prom.», «Asist.»).
  final String? etiqueta;

  const MetricChip(this.valor, {super.key, this.tono, this.etiqueta});

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final color = tono == null
        ? palette.text
        : SemanticTone.of(context, tono!).fg;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (etiqueta != null)
          Text(
            etiqueta!,
            style: AppType.caption.copyWith(
              color: palette.subtle,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        Text(
          valor,
          style: AppType.bodyStrong.copyWith(
            color: color,
            fontWeight: FontWeight.w700,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

// ── Tarjeta estadística compacta ────────────────────────────────────────────

/// Métrica en cuadrícula 2×2.
///
/// La versión anterior ([StatTile]) usa `h2` (30 px) y relleno de 16: cuatro
/// de ellas ocupaban media pantalla. Esta baja la cifra a 24 y el relleno a
/// 12, y cabe la cuadrícula entera con la lista de riesgo debajo.
class CompactStat extends StatelessWidget {
  final String etiqueta;
  final String valor;
  final String? pista;
  final SemanticKind? tono;
  final IconData? icono;
  final VoidCallback? onTap;

  /// Barra 0–1 al pie, para métricas que son una proporción de un total.
  final double? progreso;

  const CompactStat({
    super.key,
    required this.etiqueta,
    required this.valor,
    this.pista,
    this.tono,
    this.icono,
    this.onTap,
    this.progreso,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final semantico = tono == null ? null : SemanticTone.of(context, tono!);
    final color =
        semantico?.fg ?? (palette.isDark ? palette.text : palette.primary);
    final rail = semantico?.fg ?? palette.primary;

    return AppCard(
      onTap: onTap,
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpacing.gap),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        etiqueta,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppType.captionStrong.copyWith(
                          color: palette.muted,
                        ),
                      ),
                    ),
                    // El icono va suelto y apagado: identifica la tarjeta sin
                    // cuadro de color ni robarle sitio a la etiqueta.
                    if (icono != null)
                      Icon(icono, size: 16, color: palette.subtle),
                  ],
                ),
                const SizedBox(height: AppSpacing.gapXs),
                Text(
                  valor,
                  maxLines: 1,
                  style: AppType.metric.copyWith(
                    color: color,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (progreso != null) ...[
                  const SizedBox(height: AppSpacing.gapSm),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                    child: LinearProgressIndicator(
                      value: progreso!.clamp(0.0, 1.0),
                      minHeight: 4,
                      backgroundColor: palette.surfaceSunken,
                      valueColor: AlwaysStoppedAnimation(rail),
                    ),
                  ),
                ],
                if (pista != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    pista!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppType.caption.copyWith(color: palette.muted),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
