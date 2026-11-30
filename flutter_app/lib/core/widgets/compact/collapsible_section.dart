import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../ui_kit.dart';

// ── Sección desplegable ─────────────────────────────────────────────────────

/// Sección que se puede plegar, con su cabecera compacta.
///
/// Usa `ExpansionTile` del framework para no reimplementar la animación ni el
/// anuncio de accesibilidad, pero con el relleno y la tipografía del sistema.
class CollapsibleSection extends StatelessWidget {
  final String titulo;
  final String? resumen;
  final bool abiertaPorDefecto;
  final List<Widget> hijos;
  final IconData? icono;

  const CollapsibleSection({
    super.key,
    required this.titulo,
    required this.hijos,
    this.resumen,
    this.icono,
    this.abiertaPorDefecto = false,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return AppCard(
      padding: EdgeInsets.zero,
      child: Theme(
        // El divisor por defecto de ExpansionTile dibuja una línea que choca
        // con el borde de la tarjeta.
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          initiallyExpanded: abiertaPorDefecto,
          shape: const Border(),
          collapsedShape: const Border(),
          tilePadding: const EdgeInsets.symmetric(horizontal: AppSpacing.gap),
          childrenPadding: const EdgeInsets.fromLTRB(
            AppSpacing.gap,
            0,
            AppSpacing.gap,
            AppSpacing.gap,
          ),
          leading: icono == null
              ? null
              : Container(
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(
                    color: palette.surfaceAlt,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(icono, size: 16, color: palette.muted),
                ),
          title: Text(titulo, style: AppType.bodyStrong),
          subtitle: resumen == null
              ? null
              : Text(
                  resumen!,
                  style: AppType.caption.copyWith(color: palette.muted),
                ),
          expandedCrossAxisAlignment: CrossAxisAlignment.start,
          children: hijos,
        ),
      ),
    );
  }
}
