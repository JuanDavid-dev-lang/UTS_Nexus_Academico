import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { Button, Card, CardContent } from '@/shared/ui';
import { MarcoLayout } from './registro-layout';

/** Confirmación tras radicar la solicitud. */
export function RegistroEnviado({
  mensaje: enviado,
  onVolver,
}: {
  mensaje: string;
  onVolver: () => void;
}) {
  return (
    <MarcoLayout>
      <Card className="w-full max-w-lg border-border/80 shadow-md">
        <CardContent className="flex flex-col items-center p-8 text-center sm:p-10">
          <span className="grid size-16 place-items-center rounded-card bg-success-soft text-success">
            <CheckCircle2 className="size-8" aria-hidden />
          </span>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-caption font-semibold text-success">
            <Check className="size-3.5" /> Solicitud radicada
          </span>
          <h1 className="mt-3 text-h2 font-bold text-text">Solicitud enviada</h1>
          <p className="mt-2 text-body leading-relaxed text-muted">{enviado}</p>
          <div className="mt-6 w-full rounded-xl border border-border/60 bg-surface-alt/60 p-4 text-left text-caption text-muted">
            <p className="font-medium text-text">¿Qué sigue ahora?</p>
            <p className="mt-1">
              La administración o coordinación verificará tus datos y habilitará tu acceso docente.
              Recibirás la confirmación a tu correo institucional.
            </p>
          </div>
          <Button
            variant="primary"
            size="lg"
            className="mt-6 w-full"
            onClick={() => onVolver()}
          >
            Volver al inicio de sesión
          </Button>
        </CardContent>
      </Card>
    </MarcoLayout>
  );
}

/** Mientras llega el catálogo de sedes, facultades y carreras. */
export function RegistroCargando() {
  return (
    <MarcoLayout>
      <Card className="w-full max-w-md border-border/70 shadow-sm">
        <CardContent className="flex flex-col items-center justify-center gap-3 p-12 text-center">
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
          <p className="text-body font-medium text-text">Cargando catálogo institucional…</p>
          <p className="text-caption text-muted">Consultando sedes, facultades y carreras vigentes.</p>
        </CardContent>
      </Card>
    </MarcoLayout>
  );
}

/** El autorregistro está inhabilitado o el servidor no contestó. */
export function RegistroCerrado({ hayError }: { hayError: boolean }) {
  return (
    <MarcoLayout>
      <Card className="w-full max-w-md border-border/70 shadow-sm">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <div className="grid size-14 place-items-center rounded-card bg-warning-soft text-warning">
            <AlertTriangle className="size-7" aria-hidden />
          </div>
          <h1 className="text-h3 font-bold text-text">El registro está cerrado</h1>
          <p className="text-body text-muted leading-relaxed">
            {hayError
              ? 'No se pudo consultar el servidor. Verifica la dirección configurada en la pantalla de acceso.'
              : 'La administración académica tiene inhabilitado el autorregistro en este momento. Contacta a tu coordinación.'}
          </p>
          <Link to="/login" className="w-full">
            <Button variant="secondary" block size="lg">
              <ArrowLeft className="size-4" aria-hidden />
              Volver al inicio
            </Button>
          </Link>
        </CardContent>
      </Card>
    </MarcoLayout>
  );
}
