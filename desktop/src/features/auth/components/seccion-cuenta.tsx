import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
import { Badge, Button, Field, Input } from '@/shared/ui';
import { SeccionFormulario } from './registro-layout';
import type { AsignarCampo, ErroresRegistro, ValoresRegistro } from '../hooks/use-formulario-registro';

interface CamposProps {
  valores: ValoresRegistro;
  errores: ErroresRegistro;
  set: AsignarCampo;
}

const REGLAS_CONTRASENA = [
  { texto: '10+ caracteres', cumple: (p: string) => p.length >= 10 },
  { texto: 'Una mayúscula', cumple: (p: string) => /[A-Z]/.test(p) },
  { texto: 'Una minúscula', cumple: (p: string) => /[a-z]/.test(p) },
  { texto: 'Un número', cumple: (p: string) => /\d/.test(p) },
];

/** Sección 3: credenciales institucionales, con las reglas de la clave en vivo. */
export function SeccionCuenta({ valores, errores, set }: CamposProps) {
  const [verClave, setVerClave] = useState(false);

  return (
    <SeccionFormulario
      numero={3}
      titulo="Tu cuenta"
      subtitulo="Credenciales institucionales para iniciar sesión una vez aprobada la solicitud"
      icono={Lock}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Correo institucional"
          error={errores.email}
          hint="Tu buzón de correo asignado por las UTS"
          required
        >
          {props => (
            <div className="relative flex items-center">
              <Input
                {...props}
                type="email"
                autoComplete="email"
                value={valores.email}
                onChange={e => set('email', e.target.value)}
                placeholder="docente@uts.edu.co"
                required
              />
              <Mail className="pointer-events-none absolute right-3 size-4 text-muted/60" aria-hidden />
            </div>
          )}
        </Field>

        <Field
          label="Contraseña"
          error={errores.password}
          required
        >
          {props => (
            <div className="flex gap-2">
              <Input
                {...props}
                type={verClave ? 'text' : 'password'}
                autoComplete="new-password"
                value={valores.password}
                onChange={e => set('password', e.target.value)}
                placeholder="Crea una clave segura"
                required
              />
              <Button
                type="button"
                variant="ghost"
                onClick={() => setVerClave(v => !v)}
                aria-label={verClave ? 'Ocultar la contraseña' : 'Ver la contraseña'}
              >
                {verClave ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </Button>
            </div>
          )}
        </Field>
      </div>

      {/* Badges de validación en vivo de contraseña */}
      {valores.password.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {REGLAS_CONTRASENA.map(regla => (
            <Badge key={regla.texto} tone={regla.cumple(valores.password) ? 'success' : 'neutral'}>
              <KeyRound className="size-3" aria-hidden />
              {regla.texto}
            </Badge>
          ))}
        </div>
      )}
    </SeccionFormulario>
  );
}
