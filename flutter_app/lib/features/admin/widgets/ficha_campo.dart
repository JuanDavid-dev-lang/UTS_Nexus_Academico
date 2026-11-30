import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';

class FichaCampo extends StatelessWidget {
  final String label;
  final String valor;

  const FichaCampo({super.key, required this.label, required this.valor});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: AppType.caption.copyWith(color: context.palette.muted),
          ),
          const SizedBox(height: 2),
          Text(valor, style: AppType.body),
        ],
      ),
    );
  }
}
