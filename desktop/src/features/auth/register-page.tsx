import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, UserPlus } from 'lucide-react';
import { Button } from '@/shared/ui';
import { useCatalogoRegistro, useSolicitarRegistro } from './hooks/use-registro';
import { useFormularioRegistro } from './hooks/use-formulario-registro';
import { MarcoLayout } from './components/registro-layout';
import { RegistroCargando, RegistroCerrado, RegistroEnviado } from './components/registro-estados';
import { SeccionDatosPersonales } from './components/seccion-datos-personales';
import { SeccionAdscripcion } from './components/seccion-adscripcion';
import { SeccionCuenta } from './components/seccion-cuenta';
import { AvisoUsoRegistro } from './components/aviso-uso-registro';

/**
 * Solicitud de registro de un docente.
 *
 * El formulario está encadenado: la facultad y los niveles marcados deciden qué
 * programas se ofrecen. Mostrar los 32 de golpe obligaría a buscar entre
 * carreras de otra facultad, y permitiría enviar combinaciones que el servidor
 * va a rechazar convirtiendo un error evitable en un viaje de ida y vuelta.
 */
export default function RegisterPage() {
  const [enviado, setEnviado] = useState<string | null>(null);
  const navigate = useNavigate();

  const catalogo = useCatalogoRegistro();
  const formulario = useFormularioRegistro(catalogo.data);
  const solicitar = useSolicitarRegistro(setEnviado);
  const { valores, errores, set } = formulario;

  function enviar() {
    const payload = formulario.validar();
    if (payload) solicitar.mutate(payload);
  }

  if (enviado) return <RegistroEnviado mensaje={enviado} onVolver={() => navigate('/login')} />;
  if (catalogo.isPending) return <RegistroCargando />;
  if (catalogo.isError || !catalogo.data?.abierto) {
    return <RegistroCerrado hayError={catalogo.isError} />;
  }

  return (
    <MarcoLayout panelLateral>
      <div className="mx-auto w-full max-w-2xl py-4 pb-20">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-caption font-medium text-muted transition-colors hover:text-text"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Volver al inicio de sesión
          </Link>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-caption font-medium text-primary">
            Autorregistro docente
          </span>
        </div>

        <div className="mb-8">
          <h1 className="text-h2 font-bold tracking-tight text-text">Registro de docentes</h1>
          <p className="mt-1 text-body text-muted">
            Solicita tu cuenta institucional completando tu información y adscripción académica.
          </p>
        </div>

        <form
          className="flex flex-col gap-6"
          onSubmit={event => {
            event.preventDefault();
            enviar();
          }}
          noValidate
        >
          <SeccionDatosPersonales valores={valores} errores={errores} set={set} />

          <SeccionAdscripcion catalogo={catalogo.data} formulario={formulario} />

          <SeccionCuenta valores={valores} errores={errores} set={set} />

          <AvisoUsoRegistro
            aceptado={valores.aceptaAvisoUso}
            error={errores.aceptaAvisoUso}
            onCambiar={(aceptado) => set('aceptaAvisoUso', aceptado)}
          />

          {/* ACCIONES FINALES */}
          <div className="mt-2 rounded-card border border-border bg-surface p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-caption text-muted">
                <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />
                <span>
                  Tus datos son protegidos por la política de seguridad institucional de las UTS.
                </span>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={solicitar.isPending}
                disabled={solicitar.isPending}
                className="shrink-0"
              >
                <UserPlus className="size-4" aria-hidden />
                Enviar solicitud
              </Button>
            </div>
          </div>
        </form>
      </div>
    </MarcoLayout>
  );
}
