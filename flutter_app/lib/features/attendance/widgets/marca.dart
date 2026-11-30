/// Cómo llegó un estudiante a una clase.
enum Marca { presente, tarde, ausente }

/// Minutos que se asumen al marcar «tarde» sin precisar cuántos.
///
/// Es un valor por defecto de captura, no una regla: el umbral que decide si
/// una llegada cuenta como tardanza vive en `domains/attendance/patterns.ts`.
/// Diez es lo que un docente reconoce como «llegó tarde» sin tener que mirar
/// el reloj; se puede ajustar manteniendo pulsado el botón.
const int minutosTardeDefecto = 10;
