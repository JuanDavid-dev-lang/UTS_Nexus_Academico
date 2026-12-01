/// Qué APK de una publicación descarga este teléfono.
///
/// Cada publicación lleva un APK por procesador
/// (`uts-nexus-academico-vX.Y.Z_arm64-v8a.apk`, `_armeabi-v7a.apk`) y uno
/// universal (`uts-nexus-academico-vX.Y.Z.apk`). El universal trae el motor de
/// Flutter y la aplicación compilada para los dos procesadores, y un teléfono
/// solo usa uno: el de su procesador pesa la mitad.
///
/// El universal sigue publicándose por las versiones ya instaladas: toman el
/// primer asset que termina en `.apk`, y la API de GitHub los lista por nombre.
/// El sufijo va tras un `_` porque `.` ordena antes que `_`, así que el
/// universal queda primero y ningún teléfono de 32 bits recibe el de 64.
library;

/// Procesadores que tienen APK propio, con el sufijo de su nombre.
const abisConApkPropio = ['arm64-v8a', 'armeabi-v7a'];

/// Elige el asset que descargar.
///
/// [abis] es `Build.SUPPORTED_ABIS`: el orden es la preferencia del propio
/// teléfono (un arm64 lista también `armeabi-v7a`, detrás). Se toma el primer
/// procesador con APK propio y, si no hay ninguno —una publicación anterior a
/// esto, o un procesador sin APK propio—, el universal. Devuelve `null` si la
/// publicación no trae ningún APK.
Map<dynamic, dynamic>? elegirApk(List<dynamic> assets, List<String> abis) {
  String nombreDe(Map<dynamic, dynamic> asset) =>
      (asset['name'] ?? '').toString().toLowerCase();

  final apks = assets
      .whereType<Map<dynamic, dynamic>>()
      .where((asset) => nombreDe(asset).endsWith('.apk'))
      .toList();

  for (final abi in abis) {
    final sufijo = '_${abi.toLowerCase()}.apk';
    for (final apk in apks) {
      if (nombreDe(apk).endsWith(sufijo)) return apk;
    }
  }

  bool esDeUnProcesador(Map<dynamic, dynamic> apk) =>
      abisConApkPropio.any((abi) => nombreDe(apk).endsWith('_$abi.apk'));

  for (final apk in apks) {
    if (!esDeUnProcesador(apk)) return apk;
  }
  return null;
}
