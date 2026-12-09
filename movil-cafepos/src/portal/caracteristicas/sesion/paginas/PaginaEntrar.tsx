import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router';
import axios from 'axios';
import { useSesion } from '../contexto/SesionContext.tsx';
import { Entrada } from '../../../compartido/componentes/Entrada.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { mensajeDeError } from '../../../compartido/api/errores.ts';

interface Errores {
  correo?: string;
  password?: string;
}

export default function PaginaEntrar() {
  const { entrar, usuario, estado, reintentar } = useSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();

  const desde = ubicacion.state?.desde;
  const rutaValida = typeof desde?.pathname === 'string'
    && /^\/(inicio|menu(?:\/[^/]+)?|carrito|checkout|pedidos(?:\/[^/]+)?|seguimiento|historial|recompensas|perfil)\/?$/.test(desde.pathname);

  const destino = rutaValida
    ? {
        pathname: desde.pathname,
        search: desde.search ?? '',
        hash: desde.hash ?? '',
      }
    : '/inicio';

  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [verPassword, setVerPassword] = useState(false);

  function validar(): Errores {
    const e: Errores = {};
    if (!correo.trim()) e.correo = 'Escribe tu correo.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) e.correo = 'Escribe un correo válido.';
    if (!password) e.password = 'Escribe tu contraseña.';
    return e;
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const locales = validar();
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    setEnviando(true);
    try {
      await entrar(correo.trim(), password);
      navegar(destino, { replace: true });
    } catch (e) {
      const mensaje = axios.isAxiosError(e) && (!e.response || e.response.status >= 500)
        ? 'No se pudo conectar al servidor. Revisa tu conexión e intenta iniciar sesión nuevamente.'
        : mensajeDeError(e, 'No se pudo iniciar sesión.');
      if (mensaje.includes('Correo o contraseña')) setErrores({ password: mensaje });
      else setErrorGeneral(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  if (usuario) return <Navigate to={destino} replace />;

  return (
    <div className="pantalla pantalla--acceso">
      <span className="acceso__nube" aria-hidden="true" />
      <form className="acceso" onSubmit={enviar} noValidate>
        <img src="/logo.svg" alt="mima" className="acceso__logo" />
        <h1>Inicia <em>sesión</em></h1>
        <p className="acceso__bajada">Continúa para ordenar, ganar monedero y más.</p>
        {estado === 'verificando' && <p role="status">Validando tu sesión guardada…</p>}
        {estado === 'sin-conexion' && (
          <button type="button" className="enlace" onClick={reintentar} disabled={enviando}>
            Reintentar sesión guardada
          </button>
        )}
        {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}

        <Entrada icono="correo" etiqueta="Correo electrónico" error={errores.correo}>
          <input
            type="email"
            autoComplete="email"
            placeholder="Correo electrónico"
            value={correo}
            aria-invalid={Boolean(errores.correo)}
            onChange={(e) => {
              setCorreo(e.target.value);
              setErrores((actuales) => ({ ...actuales, correo: undefined }));
            }}
          />
        </Entrada>

        <Entrada
          icono="candado"
          etiqueta="Contraseña"
          error={errores.password}
          extra={
            <button type="button" className="icono-boton" aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={verPassword} onClick={() => setVerPassword(!verPassword)}>
              <Icono nombre="ojo" tam={18} />
            </button>
          }
        >
          <input
            type={verPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Contraseña"
            value={password}
            aria-invalid={Boolean(errores.password)}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrores((actuales) => ({ ...actuales, password: undefined }));
            }}
          />
        </Entrada>

        <BotonPrincipal type="submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Iniciar sesión'}
        </BotonPrincipal>
      </form>
    </div>
  );
}
