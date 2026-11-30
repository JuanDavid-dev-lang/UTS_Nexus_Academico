import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';

// ── Resumen fijo inferior ───────────────────────────────────────────────────

/// Barra fija al pie con el resumen de lo que se está capturando.
///
/// En la toma de asistencia es lo que evita el error caro: sin ella, el
/// docente termina de pasar lista de treinta y no sabe si marcó a los treinta
/// o a veintiocho hasta que guarda. Aquí el recuento está a la vista todo el
/// tiempo y el botón dice cuántos va a guardar.
class StickySummaryBar extends StatelessWidget {
  /// Pares (etiqueta, valor) que se muestran a la izquierda.
  final List<({String etiqueta, String valor, SemanticKind? tono})> metricas;
  final String etiquetaAccion;
  final VoidCallback? onAccion;
  final bool cargando;

  const StickySummaryBar({
    super.key,
    required this.metricas,
    required this.etiquetaAccion,
    this.onAccion,
    this.cargando = false,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return DecoratedBox(
      decoration: BoxDecoration(
        color: palette.surface,
        border: Border(top: BorderSide(color: palette.border)),
        // La sombra hacia arriba es lo que separa la barra del contenido que
        // pasa por debajo. Con solo el borde, en una lista larga la última fila
        // quedaba pegada a la barra y parecía formar parte de ella.
        boxShadow: AppShadows.sm(palette.isDark),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.page,
            vertical: AppSpacing.gapSm + 2,
          ),
          child: Row(
            children: [
              Expanded(
                child: Row(
                  children: [
                    for (final metrica in metricas) ...[
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            metrica.etiqueta,
                            style: AppType.caption.copyWith(
                              color: palette.subtle,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            metrica.valor,
                            style: AppType.bodyStrong.copyWith(
                              fontWeight: FontWeight.w700,
                              color: metrica.tono == null
                                  ? palette.text
                                  : SemanticTone.of(context, metrica.tono!).fg,
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(width: AppSpacing.gap + 4),
                    ],
                  ],
                ),
              ),
              FilledButton(
                onPressed: cargando ? null : onAccion,
                child: cargando
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(etiquetaAccion),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
