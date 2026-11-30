import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../auth/auth_controller.dart';
import '../sync/outbox_service.dart';
import '../theme/app_theme.dart';
import 'indicador_conexion.dart';

/// Acceso a la sesión desde la barra superior de cualquier pantalla.
///
/// Cerrar sesión vivía solo dentro de Perfil, y a Perfil no se llegaba desde
/// ninguna pestaña: había que entrar a Ajustes y bajar hasta una fila llamada
/// "Datos de la sesión". Tres toques y un nombre que no dice "salir". Aquí el
/// avatar hace de ancla —quién soy y cómo salgo, en el mismo sitio— que es
/// donde lo busca cualquiera que haya usado otra aplicación.
class SessionMenuButton extends ConsumerWidget {
  const SessionMenuButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider.select((s) => s.user));
    if (user == null) return const SizedBox.shrink();

    final scheme = Theme.of(context).colorScheme;
    final palette = context.palette;
    // El rojo canónico está calibrado para texto sobre blanco; sobre la
    // superficie oscura del menú se queda por debajo del AA que exige DESIGN.md.
    final danger = palette.danger.fg;

    // El estado de la conexión va en la misma esquina que la sesión: es
    // donde se mira «qué pasa con mi cuenta y con mis datos», y así llega a
    // todas las pantallas sin que cada una tenga que acordarse.
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const IndicadorConexion(),
        PopupMenuButton<String>(
          tooltip: 'Sesión',
          offset: const Offset(0, 48),
          onSelected: (value) async {
            switch (value) {
              case 'profile':
                context.go('/profile');
              case 'settings':
                context.go('/settings');
              case 'logout':
                await confirmLogout(context, ref);
            }
          },
          itemBuilder: (menuContext) => [
            PopupMenuItem(
              enabled: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(user.fullName, style: AppType.bodyStrong),
                  Text(
                    user.email,
                    style: AppType.caption.copyWith(color: palette.muted),
                  ),
                ],
              ),
            ),
            const PopupMenuDivider(),
            const PopupMenuItem(
              value: 'profile',
              child: ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.person_outline),
                title: Text('Mi perfil'),
              ),
            ),
            const PopupMenuItem(
              value: 'settings',
              child: ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.settings_outlined),
                title: Text('Ajustes'),
              ),
            ),
            const PopupMenuDivider(),
            PopupMenuItem(
              value: 'logout',
              child: ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.logout_outlined, color: danger),
                title: Text('Cerrar sesión', style: TextStyle(color: danger)),
              ),
            ),
          ],
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            // Anillo fino del color del borde: separa el avatar del resto de la barra
            // sin sombra ni degradado.
            child: Container(
              width: 34,
              height: 34,
              padding: const EdgeInsets.all(1.5),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: context.palette.border,
              ),
              child: CircleAvatar(
                backgroundColor: scheme.primary,
                foregroundImage: user.photoUrl != null
                    ? NetworkImage(user.photoUrl!)
                    : null,
                child: Text(
                  initialsOf(user.fullName),
                  style: AppType.captionStrong.copyWith(
                    color: scheme.onPrimary,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Iniciales para el avatar. Dos como mucho: con tres ya no se leen a 32 px.
String initialsOf(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/// Confirmación de cierre de sesión.
///
/// Vive fuera del widget porque la usan el menú y la pantalla de perfil, y dos
/// copias del mismo aviso acaban divergiendo justo en lo que importa: qué se
/// borra exactamente.
Future<void> confirmLogout(BuildContext context, WidgetRef ref) async {
  // Lo que el docente hizo sin conexión y aún no salió es la única copia que
  // existe. No se borra al cerrar sesión (queda a nombre de su cuenta y sale
  // cuando vuelva a entrar con ella), pero cerrar justo ahora impide que salga
  // hasta entonces, y eso hay que decirlo antes.
  final sinEnviar = OutboxService.instance.snapshot.entradas.length;
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: const Text('¿Cerrar sesión?'),
      content: Text(
        sinEnviar == 0
            ? 'Se borrarán tus credenciales guardadas en este dispositivo y '
                  'tendrás que ingresar de nuevo.'
            : 'Tienes $sinEnviar ${sinEnviar == 1 ? 'cambio' : 'cambios'} sin '
                  'enviar al servidor. Se quedan guardados en este teléfono, '
                  'pero no saldrán hasta que vuelvas a iniciar sesión con '
                  'esta misma cuenta.\n\nSi alguien más entra en este '
                  'teléfono antes, no los verá ni los enviará.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialogContext, false),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: dialogContext.palette.danger.fg,
          ),
          onPressed: () => Navigator.pop(dialogContext, true),
          child: const Text('Cerrar sesión'),
        ),
      ],
    ),
  );

  if (confirmed != true) return;
  await ref.read(authControllerProvider.notifier).logout();
  if (context.mounted) context.go('/login');
}
