import { cn } from '@/shared/lib/cn';

/**
 * Section header used at the top of every page body.
 *
 * Title answers "where am I", subtitle answers "what can I do here" - the two
 * questions that make navigation feel obvious instead of guessed.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  /**
   * Línea corta encima del título: el periodo activo, la materia, el grupo.
   *
   * Antes ese contexto se metía en el subtítulo y competía con la explicación
   * de la pantalla; o se colgaba de un chip suelto a la derecha, donde no se
   * lee porque el ojo entra por el título.
   */
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    // Cabecera editorial: título a la izquierda, un filo debajo que la separa
    // del contenido. El filo es lo que hace que la página tenga un principio;
    // sin él, el título flotaba sobre el fondo y la primera tarjeta competía
    // con él por ser lo primero que se lee.
    <header
      className={cn(
        'relative flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-5',
        className,
      )}
    >
      {/* La firma UTS asienta el título sobre su filo: el guion y el punto
          montan el borde inferior por el inicio. Es lo que hace reconocible
          cada pantalla sin un bloque de color (DESIGN.md §4.1). */}
      <span aria-hidden className="firma firma-filete absolute -bottom-0.5 left-0" />
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow ? (
          // Contexto (periodo, materia, grupo) en voz baja: no es un titular
          // sobre el titular, es dónde estás.
          <div className="flex items-center gap-2 text-caption font-medium text-muted">
            {eyebrow}
          </div>
        ) : null}
        {/* En un teléfono el h1 de 36 px partía «Riesgo académico» en dos
            líneas y empujaba el contenido media pantalla hacia abajo. */}
        <h1 className="text-h2 font-semibold leading-tight tracking-[-0.025em] [text-wrap:balance] text-text @2xl:text-h1">
          {title}
        </h1>
        {subtitle ? <p className="line-clamp-2 max-w-prose text-body text-muted @2xl:line-clamp-none">{subtitle}</p> : null}
      </div>
      {/* En un hueco estrecho (teléfono, ventana angosta) los botones van en
          UNA fila que se desliza de lado, con un desvanecido al final que
          dice que hay más. Antes bajaban de línea y en 390 px eran dos o tres
          filas de botones antes del primer dato. Desde @2xl vuelven a
          repartirse con `flex-wrap`, como siempre. */}
      {actions ? (
        <div
          className={cn(
            '-mx-4 flex w-[calc(100%+2rem)] min-w-0 flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1',
            'scrollbar-none [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]',
            '@2xl:mx-0 @2xl:w-auto @2xl:max-w-full @2xl:flex-wrap @2xl:overflow-visible @2xl:px-0 @2xl:pb-0 @2xl:[mask-image:none]',
            '[&>*]:shrink-0',
            // La acción principal va siempre al final de `actions` (convención
            // de todas las pantallas); en la fila deslizable se adelanta para
            // que se vea sin desplazar.
            '[&>*:last-child]:order-first @2xl:[&>*:last-child]:order-none',
          )}
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/**
 * Cabecera sobre la superficie de marca.
 *
 * Para la pantalla que representa a la aplicación —el panel—, no para todas: si
 * cada pantalla abriera con un bloque verde, el verde dejaría de significar
 * «esto es UTS Nexus» y pasaría a significar «esto es una cabecera».
 */
export function PageHero({
  title,
  subtitle,
  eyebrow,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  /** Métricas o accesos que van dentro del bloque, bajo el título. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('surface-brand p-6 @2xl:p-7', className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          {eyebrow ? (
            <div className="flex items-center gap-2 text-caption font-medium text-white/75 dark:text-muted">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="text-h2 font-semibold leading-tight tracking-[-0.025em] [text-wrap:balance]">
            {title}
          </h1>
          {subtitle ? (
            <p className="max-w-prose text-body text-white/75 dark:text-muted">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="mt-5">{children}</div> : null}
    </section>
  );
}

/** Wraps a page body with consistent padding, max width and scroll behaviour. */
export function PageContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('scrollbar-slim h-full overflow-y-auto', className)}>
      {/* p-6 / gap-4 are DESIGN.md S7's 24px page padding and 16px gap. En un
          hueco angosto (teléfono) el margen baja a 16 px y abajo se deja sitio
          para el botón flotante de Rubri, que si no tapa la última fila. */}
      <div className="mx-auto flex max-w-[1600px] flex-col gap-4 p-4 pb-24 @2xl:px-6 @2xl:pt-6">
        {children}
      </div>
    </div>
  );
}

/**
 * Título de una sección dentro de una página.
 *
 * El escalón intermedio que faltaba entre el h1 de la pantalla y el título de
 * una tarjeta. Sin él, una sección con cuatro tarjetas dentro se anunciaba con
 * un `text-h3` que pesaba igual que el contenido que agrupaba.
 */
export function SectionHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-2', className)}>
      <div className="flex min-w-0 flex-col">
        <h2 className="text-h3 font-semibold tracking-[-0.02em] text-text">{title}</h2>
        {description ? <p className="text-caption text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
