import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../ui_kit.dart';

// ── Estados de carga y vacío ────────────────────────────────────────────────

/// Lista de esqueletos con la forma de [AcademicRow].
///
/// Reserva el alto real de las filas para que la pantalla no salte cuando
/// llegan los datos: un indicador circular centrado no consigue eso.
class SkeletonRows extends StatelessWidget {
  final int filas;
  const SkeletonRows({super.key, this.filas = 6});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: List.generate(
        filas,
        (_) => const Padding(
          padding: EdgeInsets.only(bottom: AppSpacing.gapSm),
          child: SkeletonBox(
            height: AppSpacing.rowHeight,
            radius: AppSpacing.radiusCard,
          ),
        ),
      ),
    );
  }
}

/// Estado vacío compacto: cabe dentro de una sección, no ocupa la pantalla.
class CompactEmpty extends StatelessWidget {
  final IconData icono;
  final String mensaje;
  final Widget? accion;

  const CompactEmpty({
    super.key,
    required this.mensaje,
    this.icono = Icons.inbox_outlined,
    this.accion,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.gap),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(7),
            decoration: BoxDecoration(
              color: palette.surfaceAlt,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icono, size: 16, color: palette.muted),
          ),
          const SizedBox(width: AppSpacing.gap),
          Expanded(
            child: Text(
              mensaje,
              style: AppType.caption.copyWith(color: palette.muted),
            ),
          ),
          if (accion != null) accion!,
        ],
      ),
    );
  }
}

/// Encabezado de sección compacto: título en `bodyStrong`, alineado a la
/// izquierda y sin adornos, con acción opcional a la derecha.
///
/// Sustituye a [SectionHeader], que usa `h2` (30 px) y gasta 40 dp de alto por
/// cada sección. Sin versalitas, sin marca de acento y sin filete: lo separa el
/// espacio, como en los encabezados del escritorio.
class CompactSectionHeader extends StatelessWidget {
  final String titulo;
  final String? accion;
  final VoidCallback? onAccion;

  const CompactSectionHeader(
    this.titulo, {
    super.key,
    this.accion,
    this.onAccion,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.gapSm),
      child: Row(
        children: [
          Expanded(
            child: Text(
              titulo,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppType.bodyStrong.copyWith(
                color: palette.text,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          if (accion != null && onAccion != null)
            // `TextButton` respeta el objetivo táctil por su relleno mínimo:
            // el texto mide 13 px pero la zona pulsable sigue en 48.
            TextButton(
              onPressed: onAccion,
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.gapSm,
                ),
                minimumSize: const Size(0, AppSpacing.tapTargetMin),
                textStyle: AppType.captionStrong,
              ),
              child: Text(accion!),
            ),
        ],
      ),
    );
  }
}
