import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../firma_uts.dart';

// ── Cabecera de página ──────────────────────────────────────────────────────

/// Cabecera compacta de pantalla.
///
/// Sustituye al `AppBar` con `h3` más subtítulo, que gastaba unos 88 dp antes
/// de la primera fila útil. Esta se queda en 56 con la misma información:
/// título en `bodyStrong`, contexto en `caption` a su lado y las acciones en
/// la misma línea.
class CompactHeader extends StatelessWidget implements PreferredSizeWidget {
  final String titulo;

  /// Contexto: el periodo, el grupo, cuántos hay. Va junto al título, no debajo.
  final String? contexto;
  final List<Widget> acciones;
  final Widget? leading;

  const CompactHeader({
    super.key,
    required this.titulo,
    this.contexto,
    this.acciones = const [],
    this.leading,
  });

  @override
  Size get preferredSize => const Size.fromHeight(56);

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return AppBar(
      toolbarHeight: 56,
      titleSpacing: leading == null ? AppSpacing.page : 0,
      leading: leading,
      automaticallyImplyLeading: leading != null,
      // La firma UTS en la esquina inferior, alineada con el título: es lo
      // que hace reconocible cada pantalla sin un bloque de color
      // (DESIGN.md §4.1). Va en `flexibleSpace` para no sumar alto.
      flexibleSpace: Align(
        alignment: AlignmentDirectional.bottomStart,
        child: Padding(
          padding: EdgeInsetsDirectional.only(
            start: leading == null ? AppSpacing.page : kToolbarHeight,
          ),
          child: const FirmaUts(),
        ),
      ),
      title: Row(
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        children: [
          Flexible(
            child: Text(
              titulo,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppType.bodyStrong.copyWith(fontWeight: FontWeight.w700),
            ),
          ),
          if (contexto != null && contexto!.isNotEmpty) ...[
            const SizedBox(width: AppSpacing.gapSm),
            Flexible(
              child: Text(
                contexto!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppType.caption.copyWith(color: palette.muted),
              ),
            ),
          ],
        ],
      ),
      actions: acciones,
    );
  }
}
