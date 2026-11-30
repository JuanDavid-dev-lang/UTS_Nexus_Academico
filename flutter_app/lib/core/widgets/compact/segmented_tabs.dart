import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';

// ── Control segmentado ──────────────────────────────────────────────────────

/// Elige una vista entre dos o tres mutuamente excluyentes.
///
/// No es lo mismo que [FilterChipCompact] y por eso es otro componente: los
/// chips son filtros —se pueden apagar todos, se pueden combinar— y esto es un
/// interruptor de posición, donde siempre hay exactamente una elegida. Pintar
/// un interruptor como una fila de chips deja al usuario preguntándose si
/// puede apagar el que está encendido.
///
/// Máximo tres opciones: con cuatro las etiquetas se recortan en un teléfono
/// de 360 dp y deja de leerse cuál es cuál.
class SegmentedTabs extends StatelessWidget {
  final List<String> opciones;
  final int indice;
  final ValueChanged<int> onCambio;

  const SegmentedTabs({
    super.key,
    required this.opciones,
    required this.indice,
    required this.onCambio,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Container(
      height: 40,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        // El carril va hundido y la pestaña activa elevada: es esa relación la
        // que se lee como «esta está encima» en vez de «esta está pintada de
        // otro color».
        color: palette.surfaceSunken,
        borderRadius: BorderRadius.circular(AppSpacing.radiusInput),
      ),
      child: Row(
        children: [
          for (var i = 0; i < opciones.length; i++)
            Expanded(
              child: Semantics(
                button: true,
                selected: i == indice,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onCambio(i),
                  child: AnimatedContainer(
                    duration: AppMotion.fast,
                    curve: AppMotion.curve,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: i == indice ? palette.surface : Colors.transparent,
                      borderRadius: BorderRadius.circular(
                        AppSpacing.radiusInput - 3,
                      ),
                      boxShadow: i == indice
                          ? AppShadows.sm(palette.isDark)
                          : null,
                    ),
                    child: Text(
                      opciones[i],
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppType.captionStrong.copyWith(
                        color: i == indice ? palette.text : palette.muted,
                        fontWeight: i == indice
                            ? FontWeight.w700
                            : FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
