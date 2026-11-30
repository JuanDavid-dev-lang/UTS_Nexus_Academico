import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../admin/admin_mode_provider.dart';
import '../theme/app_theme.dart';
import 'app_scaffold.dart';
import 'session_menu.dart';

/// Hoja de «Más»: cuadrícula de accesos en vez de una columna de `ListTile`.
///
/// Diez entradas en columna son unos 560 dp y no caben sin desplazar en
/// ningún teléfono; en cuadrícula de tres caben todas de un vistazo, que es
/// lo que un menú tiene que hacer. Cada celda mantiene 72 dp de alto, por
/// encima del objetivo táctil.
///
/// Devuelve el `Future` de la hoja para que quien la abre sepa cuándo se
/// cierra. Las acciones llegan como funciones porque la navegación y el editor
/// pertenecen al scaffold.
Future<void> mostrarHojaDeMas({
  required BuildContext context,
  required WidgetRef ref,
  required String rutaActual,
  required List<NavDestination> secundarios,
  required String? userId,
  required GlobalKey Function(String ruta) claveCelda,
  required void Function(String ruta) irA,
  required VoidCallback abrirEditor,
}) {
  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    // Sin `isScrollControlled` la hoja se queda en media pantalla y, con el
    // tamaño de fuente del sistema subido, Flutter recorta las últimas filas
    // sin barra de desplazamiento: dejan de existir.
    isScrollControlled: true,
    constraints: BoxConstraints(
      maxHeight: MediaQuery.sizeOf(context).height * 0.85,
    ),
    builder: (contextoHoja) {
      final palette = AppPalette.of(contextoHoja);
      // El rojo canónico está calibrado para texto sobre blanco; en oscuro
      // hay que aclararlo o cae por debajo del AA que exige DESIGN.md.
      final danger = palette.danger.fg;

      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.page,
            0,
            AppSpacing.page,
            AppSpacing.gap,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.gap),
                child: Row(
                  children: [
                    Text(
                      'Más secciones',
                      style: AppType.captionStrong.copyWith(
                        fontWeight: FontWeight.w700,
                        color: palette.muted,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.gapSm),
                    Expanded(child: Divider(height: 1, color: palette.border)),
                  ],
                ),
              ),

              GridView.count(
                crossAxisCount: 3,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: AppSpacing.gapSm,
                mainAxisSpacing: AppSpacing.gapSm,
                childAspectRatio: 0.95,
                children: [
                  for (final destino in secundarios)
                    CeldaDeMenu(
                      key: claveCelda(destino.route),
                      destino: destino,
                      activo: rutaActual == destino.route,
                      onTap: () {
                        Navigator.of(contextoHoja).pop();
                        irA(destino.route);
                      },
                    ),
                ],
              ),

              // La sesión va abajo y separada: no es «otra sección más», y
              // cerrarla por error al buscar Reportes sería caro.
              const SizedBox(height: AppSpacing.gap),
              Divider(height: 1, color: palette.border),
              const SizedBox(height: AppSpacing.gapSm),
              if (ref.watch(isAdminModeActiveProvider))
                ListTile(
                  leading: IconoDeMenu(
                    icono: Icons.admin_panel_settings_outlined,
                    color: palette.primary,
                    fondo: palette.primarySoft,
                  ),
                  title: const Text('Supervisión Admin'),
                  subtitle: const Text(
                    'Previsualización de docentes y cuentas',
                  ),
                  trailing: Icon(
                    Icons.chevron_right,
                    size: 18,
                    color: palette.subtle,
                  ),
                  onTap: () {
                    Navigator.of(contextoHoja).pop();
                    context.push('/admin-supervision');
                  },
                ),
              if (userId != null)
                ListTile(
                  leading: IconoDeMenu(
                    icono: Icons.drag_indicator_outlined,
                    color: palette.primary,
                    fondo: palette.primarySoft,
                  ),
                  title: const Text('Personalizar menú'),
                  subtitle: const Text('Ordena los cuatro accesos principales'),
                  trailing: Icon(
                    Icons.chevron_right,
                    size: 18,
                    color: palette.subtle,
                  ),
                  onTap: () {
                    Navigator.of(contextoHoja).pop();
                    abrirEditor();
                  },
                ),
              ListTile(
                leading: IconoDeMenu(
                  icono: Icons.person_outline,
                  color: palette.primary,
                  fondo: palette.primarySoft,
                ),
                title: const Text('Mi perfil'),
                trailing: Icon(
                  Icons.chevron_right,
                  size: 18,
                  color: palette.subtle,
                ),
                selected: rutaActual == '/profile',
                onTap: () {
                  Navigator.of(contextoHoja).pop();
                  irA('/profile');
                },
              ),
              ListTile(
                leading: IconoDeMenu(
                  icono: Icons.logout_outlined,
                  color: danger,
                  fondo: SemanticTone.of(contextoHoja, SemanticKind.danger).bg,
                ),
                title: Text(
                  'Cerrar sesión',
                  style: TextStyle(color: danger, fontWeight: FontWeight.w600),
                ),
                onTap: () async {
                  Navigator.of(contextoHoja).pop();
                  await confirmLogout(context, ref);
                },
              ),
            ],
          ),
        ),
      );
    },
  );
}

/// Icono de una entrada de menú, dentro de su cuadro de color.
///
/// El cuadro le da al icono un tamaño constante independientemente del glifo:
/// sin él, `Icons.description_outlined` ocupa visualmente bastante menos que
/// `Icons.campaign_outlined` al mismo `size`, y una columna de entradas de menú
/// queda con los iconos bailando de tamaño.
class IconoDeMenu extends StatelessWidget {
  final IconData icono;
  final Color color;
  final Color fondo;

  const IconoDeMenu({
    super.key,
    required this.icono,
    required this.color,
    required this.fondo,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 34,
      height: 34,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: fondo,
        borderRadius: BorderRadius.circular(AppSpacing.radiusInput - 2),
      ),
      child: Icon(icono, size: 18, color: color),
    );
  }
}

/// Celda de la cuadrícula de «Más».
class CeldaDeMenu extends StatelessWidget {
  final NavDestination destino;
  final bool activo;
  final VoidCallback onTap;

  const CeldaDeMenu({
    super.key,
    required this.destino,
    required this.activo,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;

    return Semantics(
      button: true,
      selected: activo,
      label: destino.label,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.gapXs,
              vertical: AppSpacing.gapSm,
            ),
            decoration: BoxDecoration(
              color: activo ? palette.primarySoft : palette.surface,
              borderRadius: BorderRadius.circular(AppSpacing.radiusCard),
              border: Border.all(
                color: activo ? palette.primary : palette.border,
                width: activo ? 1.5 : 1,
              ),
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // El icono siempre en tinta de marca: nueve cuadros grises
                // eran nueve celdas iguales; con el tinte, cada acceso se lee
                // como el botón que es.
                IconoDeMenu(
                  icono: destino.icon,
                  color: palette.primary,
                  fondo: activo ? palette.primaryTint : palette.primarySoft,
                ),
                const SizedBox(height: AppSpacing.gapSm),
                Text(
                  destino.label,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppType.caption.copyWith(
                    color: activo ? palette.primary : palette.text,
                    fontWeight: activo ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
