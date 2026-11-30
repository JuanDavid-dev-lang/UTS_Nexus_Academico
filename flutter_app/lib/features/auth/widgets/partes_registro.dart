import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/password_policy.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../usage/aviso_uso.dart';
import 'seccion_registro.dart';

/// Confirmación tras radicar la solicitud.
class RegistroEnviadoCard extends StatelessWidget {
  final String mensaje;

  const RegistroEnviadoCard({super.key, required this.mensaje});

  @override
  Widget build(BuildContext context) {
    final muted = context.palette.muted;
    return Center(
      child: SingleChildScrollView(
        padding: AppSpacing.pagePadding,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: AppCard(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    color: SemanticTone.of(context, SemanticKind.success).bg,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.check_circle_outline,
                    size: 38,
                    color: SemanticTone.of(context, SemanticKind.success).fg,
                  ),
                ),
                const SizedBox(height: 16),
                StatusPill.success('Solicitud radicada', icon: Icons.check),
                const SizedBox(height: 12),
                Text(
                  '¡Solicitud enviada!',
                  style: AppType.h2,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  mensaje,
                  style: AppType.body.copyWith(color: muted),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surfaceContainerHighest
                        .withValues(alpha: 0.5),
                    borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
                    border: Border.all(color: Theme.of(context).dividerColor),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        Icons.info_outline,
                        size: 18,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'La administración revisará tu adscripción para autorizar el acceso. Te notificaremos a tu correo institucional.',
                          style: AppType.caption.copyWith(color: muted),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: () => context.go('/login'),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: const Text('Volver al inicio de sesión'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Registro cerrado por la administración o catálogo no disponible.
class RegistroCerradoCard extends StatelessWidget {
  final String? error;

  const RegistroCerradoCard({super.key, required this.error});

  @override
  Widget build(BuildContext context) {
    final muted = context.palette.muted;
    return Center(
      child: Padding(
        padding: AppSpacing.pagePadding,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: AppCard(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.lock_clock_outlined,
                  size: 48,
                  color: Theme.of(context).colorScheme.error,
                ),
                const SizedBox(height: 16),
                Text(
                  error ?? 'El registro está cerrado',
                  style: AppType.h3,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  error != null
                      ? 'Revisa la dirección del servidor en la pantalla de acceso.'
                      : 'La administración académica tiene cerrado el autorregistro en este momento. Contacta a tu coordinación.',
                  style: AppType.body.copyWith(color: muted),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                OutlinedButton.icon(
                  onPressed: () {
                    if (context.canPop()) {
                      context.pop();
                    } else {
                      context.go('/login');
                    }
                  },
                  icon: const Icon(Icons.arrow_back),
                  label: const Text('Volver al inicio'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Banner de cabecera del formulario.
class BannerRegistro extends StatelessWidget {
  const BannerRegistro({super.key});

  @override
  Widget build(BuildContext context) {
    return BrandSurface(
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.school_outlined,
              size: 28,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Únete a la docencia UTS',
                  style: AppType.bodyStrong.copyWith(color: Colors.white),
                ),
                const SizedBox(height: 2),
                Text(
                  'Solicita tu cuenta institucional para gestionar tus notas y grupos.',
                  style: AppType.caption.copyWith(
                    color: Colors.white.withValues(alpha: 0.85),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Sección 3 del registro: correo y contraseña, con los requisitos de la clave a la vista.
class SeccionCuenta extends StatelessWidget {
  final TextEditingController email;
  final TextEditingController password;
  final bool obscurePassword;
  final VoidCallback onAlternarClave;

  const SeccionCuenta({
    super.key,
    required this.email,
    required this.password,
    required this.obscurePassword,
    required this.onAlternarClave,
  });

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CabeceraSeccion(
            numero: '3',
            icono: Icons.lock_outline,
            titulo: 'Tu cuenta',
            subtitulo: 'Credenciales para ingresar al sistema',
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: email,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            decoration: const InputDecoration(
              labelText: 'Correo institucional',
              hintText: 'nombre@uts.edu.co',
              prefixIcon: Icon(Icons.mail_outline),
              isDense: true,
            ),
            validator: (v) =>
                RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v?.trim() ?? '')
                ? null
                : 'Escribe un correo institucional válido',
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: password,
            obscureText: obscurePassword,
            decoration: InputDecoration(
              labelText: 'Contraseña',
              hintText: 'Crea una clave segura',
              prefixIcon: const Icon(Icons.key_outlined),
              isDense: true,
              suffixIcon: IconButton(
                icon: Icon(
                  obscurePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                ),
                tooltip: obscurePassword
                    ? 'Mostrar contraseña'
                    : 'Ocultar contraseña',
                onPressed: () => onAlternarClave(),
              ),
            ),
            validator: (v) => revisarPassword(v ?? ''),
          ),

          // Badges dinámicos de cumplimiento de contraseña
          if (password.text.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                PasswordBadge(
                  texto: '10+ caracteres',
                  cumplida: password.text.length >= minPassword,
                ),
                PasswordBadge(
                  texto: 'Mayúscula',
                  cumplida: RegExp(r'[A-Z]').hasMatch(password.text),
                ),
                PasswordBadge(
                  texto: 'Minúscula',
                  cumplida: RegExp(r'[a-z]').hasMatch(password.text),
                ),
                PasswordBadge(
                  texto: 'Número',
                  cumplida: RegExp(r'[0-9]').hasMatch(password.text),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Aviso de uso y privacidad: visible y aceptado antes de enviar.
class AvisoUsoRegistro extends StatelessWidget {
  final bool aceptado;
  final bool sinMarcar;
  final ValueChanged<bool> onChanged;

  const AvisoUsoRegistro({
    super.key,
    required this.aceptado,
    required this.sinMarcar,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(avisoUsoTitulo, style: AppType.bodyStrong),
          const SizedBox(height: AppSpacing.gapSm),
          TextoAvisoUso(
            estilo: AppType.caption.copyWith(color: context.palette.muted),
          ),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: aceptado,
            onChanged: (v) => onChanged(v ?? false),
            title: const Text('He leído el aviso de uso y privacidad'),
          ),
          if (sinMarcar)
            Text(
              'Lee el aviso de uso y privacidad y marca la casilla.',
              style: AppType.caption.copyWith(
                color: SemanticTone.of(context, SemanticKind.danger).fg,
              ),
            ),
        ],
      ),
    );
  }
}
