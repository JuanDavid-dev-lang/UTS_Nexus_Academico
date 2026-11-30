import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

class CabeceraSeccion extends StatelessWidget {
  final String numero;
  final IconData icono;
  final String titulo;
  final String subtitulo;

  const CabeceraSeccion({
    super.key,
    required this.numero,
    required this.icono,
    required this.titulo,
    required this.subtitulo,
  });

  @override
  Widget build(BuildContext context) {
    final muted = context.palette.muted;

    return Row(
      children: [
        Container(
          width: 28,
          height: 28,
          decoration: BoxDecoration(
            color: Theme.of(
              context,
            ).colorScheme.primary.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          alignment: Alignment.center,
          child: Text(
            numero,
            style: AppType.captionStrong.copyWith(
              color: Theme.of(context).colorScheme.primary,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Icon(icono, size: 20, color: Theme.of(context).colorScheme.primary),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(titulo, style: AppType.bodyStrong),
              Text(subtitulo, style: AppType.caption.copyWith(color: muted)),
            ],
          ),
        ),
      ],
    );
  }
}

class PasswordBadge extends StatelessWidget {
  final String texto;
  final bool cumplida;

  const PasswordBadge({super.key, required this.texto, required this.cumplida});

  @override
  Widget build(BuildContext context) {
    final success = SemanticTone.of(context, SemanticKind.success);
    final muted = context.palette.muted;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: cumplida
            ? success.bg
            : Theme.of(
                context,
              ).colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
        border: Border.all(
          color: cumplida ? success.border : Theme.of(context).dividerColor,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            cumplida ? Icons.check : Icons.circle_outlined,
            size: 12,
            color: cumplida ? success.fg : muted,
          ),
          const SizedBox(width: 4),
          Text(
            texto,
            style: AppType.caption.copyWith(
              fontSize: 11,
              color: cumplida ? success.fg : muted,
              fontWeight: cumplida ? FontWeight.w600 : FontWeight.normal,
            ),
          ),
        ],
      ),
    );
  }
}
