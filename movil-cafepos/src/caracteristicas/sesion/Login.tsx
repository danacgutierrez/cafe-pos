import { useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { URL_API } from '../../compartido/api/api';
import { mensajeDeError } from '../../compartido/api/errores';
import type { Sesion } from '../../compartido/api/tipos';
import { iniciarSesion } from './servicio';
import { validarAcceso } from './validacion';

export function Login({ aviso, onEntrar }: { aviso: string; onEntrar: (sesion: Sesion) => void }) {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const peticion = useRef<AbortController | null>(null);
  useEffect(() => () => peticion.current?.abort(), []);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (cargando) return;
    const problema = validarAcceso(correo, password);
    setError(problema);
    if (problema) return;
    const controller = new AbortController();
    peticion.current = controller;
    setCargando(true);
    try {
      const sesion = await iniciarSesion(correo, password, controller.signal);
      if (!controller.signal.aborted) onEntrar(sesion);
    } catch (fallo) {
      if (controller.signal.aborted) return;
      setPassword('');
      setError(axios.isAxiosError(fallo)
        ? fallo.response?.status === 401
          ? 'Correo o contraseña incorrectos.'
          : mensajeDeError(fallo, 'No pudimos conectar con la cafetería. Revisa tu conexión e inténtalo de nuevo.')
        : fallo instanceof Error ? fallo.message : 'No pudimos iniciar sesión.');
    } finally {
      if (!controller.signal.aborted) setCargando(false);
    }
  }

  return (
    <section className="acceso">
      <header className="encabezado-pagina">
        <p className="etiqueta">Bienvenido a tu cafetería</p>
        <h1>Qué gusto verte</h1>
        <p>Entra con la misma cuenta que usas en el portal de Café POS.</p>
      </header>
      {aviso && <p className="aviso" role="status">{aviso}</p>}
      <form className="tarjeta formulario" onSubmit={enviar} aria-busy={cargando}>
        <h2>Iniciar sesión</h2>
        <fieldset disabled={cargando}>
          <label htmlFor="correo">Correo electrónico</label>
          <input id="correo" name="correo" type="email" autoComplete="username" inputMode="email"
            autoCapitalize="none" spellCheck={false} required value={correo}
            onChange={(e) => setCorreo(e.target.value)} />
          <label htmlFor="password">Contraseña</label>
          <div className="campo-password">
            <input id="password" name="password" type={visible ? 'text' : 'password'}
              autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="mostrar-password" aria-controls="password"
              aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </fieldset>
        {error && <p className="aviso error" role="alert">{error}</p>}
        <button className="boton principal" type="submit" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <details className="conexion">
        <summary>Conexión con el servicio</summary>
        <p>Dirección configurada: <span className="url-servicio">{URL_API}</span></p>
        <p>La URL se configura con VITE_API_URL antes de generar la aplicación. Consulta el README móvil.</p>
      </details>
    </section>
  );
}
