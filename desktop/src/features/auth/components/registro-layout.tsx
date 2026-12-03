import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Logo } from '@/shared/ui/logo';

export function MarcoLayout({
  children,
  panelLateral = false,
}: {
  children: React.ReactNode;
  panelLateral?: boolean;
}) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      {panelLateral && (
        <aside className="relative hidden w-80 shrink-0 flex-col justify-between overflow-y-auto bg-primary p-8 text-on-primary lg:flex xl:w-96">
          <div className="relative flex items-center gap-3">
            <Logo size={44} alt="" />
            <div className="flex flex-col">
              <span className="text-body font-bold leading-tight text-on-primary">UTS Nexus Académico</span>
              <span className="text-caption text-on-primary/80">Universitaria Tecnológica de Santander</span>
            </div>
          </div>

          <div className="relative flex flex-col gap-4 py-6">
            <h2 className="text-h2 font-semibold leading-tight tracking-[-0.025em] text-on-primary">
              Forma parte de la comunidad académica UTS.
            </h2>
            <p className="text-body leading-relaxed text-on-primary/90">
              Gestiona tus calificaciones, el control de asistencia y el seguimiento a tus estudiantes en una plataforma ágil y moderna.
            </p>

            <div className="mt-2 flex flex-col gap-3 text-caption text-on-primary/95">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-on-primary" />
                <span>Adscripción oficial a tus sedes y facultades</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-on-primary" />
                <span>Validación directa por parte de la coordinación</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-on-primary" />
                <span>Cálculos automáticos bajo el reglamento institucional</span>
              </div>
            </div>
          </div>

          <p className="relative flex items-center gap-2 text-caption text-on-primary/80">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            Universitaria Tecnológica de Santander · Bucaramanga
          </p>
        </aside>
      )}

      <main
        className={`flex h-full min-h-0 flex-1 justify-center overflow-y-auto px-4 py-8 sm:px-8 ${
          !panelLateral ? 'items-center' : 'items-start'
        }`}
      >
        {children}
      </main>
    </div>
  );
}

export function SeccionFormulario({
  numero,
  titulo,
  subtitulo,
  icono: Icono,
  children,
}: {
  numero: number;
  titulo: string;
  subtitulo?: string;
  icono: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3 border-b border-border/60 pb-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-soft text-caption font-semibold tabular text-primary">
          {numero}
        </span>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <Icono className="size-4 text-muted" />
            <h2 className="text-body font-bold text-text">{titulo}</h2>
          </div>
          {subtitulo && <p className="mt-0.5 text-caption text-muted">{subtitulo}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
