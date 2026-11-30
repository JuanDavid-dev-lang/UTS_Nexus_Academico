import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';

// ── Barra de filtros ────────────────────────────────────────────────────────

/// Barra de filtros horizontal y desplazable.
///
/// Va pegada bajo la cabecera y no dentro del contenido: si se desplazara con
/// la lista, cambiar de filtro obligaría a subir hasta arriba cada vez.
class FilterBar extends StatelessWidget implements PreferredSizeWidget {
  final List<Widget> hijos;
  const FilterBar({super.key, required this.hijos});

  @override
  Size get preferredSize => const Size.fromHeight(52);

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Container(
      height: 52,
      decoration: BoxDecoration(
        // Del color del fondo de página y no de la superficie de card: la barra
        // de filtros contiene, no presenta, y con el color de card era otra
        // superficie blanca más pegada a la cabecera, con una línea entre las
        // dos que no separaba nada.
        color: palette.bg,
        border: Border(bottom: BorderSide(color: palette.border)),
      ),
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.page,
          vertical: AppSpacing.gapSm,
        ),
        itemCount: hijos.length,
        separatorBuilder: (_, __) => const SizedBox(width: AppSpacing.gapSm),
        itemBuilder: (_, indice) => hijos[indice],
      ),
    );
  }
}

/// Chip de filtro seleccionable.
class FilterChipCompact extends StatelessWidget {
  final String etiqueta;
  final bool activo;
  final VoidCallback onTap;
  final IconData? icono;

  /// Cifra a la derecha de la etiqueta: cuántos hay bajo ese filtro.
  final int? recuento;

  const FilterChipCompact({
    super.key,
    required this.etiqueta,
    required this.activo,
    required this.onTap,
    this.icono,
    this.recuento,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    // Seleccionado va RELLENO, no con una capa al 16% y borde de color. Con la
    // capa translúcida, en una barra de seis chips el activo se distinguía por
    // un fondo dos tonos más oscuro y había que buscarlo; relleno se encuentra
    // sin buscarlo, que es lo único que un filtro activo tiene que hacer.
    final fondo = activo ? palette.primary : palette.surface;
    final frente = activo ? palette.onPrimary : palette.muted;

    return Semantics(
      button: true,
      selected: activo,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppSpacing.radiusChip),
          onTap: onTap,
          child: AnimatedContainer(
            duration: AppMotion.fast,
            curve: AppMotion.curve,
            // El alto mínimo garantiza el objetivo táctil aunque el chip mida
            // poco de ancho; el relleno solo controla la densidad horizontal.
            constraints: const BoxConstraints(
              minHeight: AppSpacing.tapTargetMin - 8,
            ),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
            decoration: BoxDecoration(
              color: fondo,
              borderRadius: BorderRadius.circular(AppSpacing.radiusChip),
              border: Border.all(
                color: activo ? palette.primary : palette.border,
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icono != null) ...[
                  Icon(icono, size: 15, color: frente),
                  const SizedBox(width: AppSpacing.gapXs + 1),
                ],
                Text(
                  etiqueta,
                  style: AppType.captionStrong.copyWith(
                    color: frente,
                    fontWeight: activo ? FontWeight.w700 : FontWeight.w600,
                  ),
                ),
                if (recuento != null) ...[
                  const SizedBox(width: AppSpacing.gapXs + 1),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 5,
                      vertical: 1,
                    ),
                    decoration: BoxDecoration(
                      color: activo
                          ? frente.withValues(alpha: 0.2)
                          : palette.surfaceSunken,
                      borderRadius: BorderRadius.circular(
                        AppSpacing.radiusPill,
                      ),
                    ),
                    child: Text(
                      '$recuento',
                      style: AppType.caption.copyWith(
                        color: frente,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
