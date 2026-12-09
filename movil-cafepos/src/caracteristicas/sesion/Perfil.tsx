import { useEffect, useRef, useState, type FormEvent } from 'react';
import { URL_API } from '../../compartido/api/api';
import { mensajeDeError } from '../../compartido/api/errores';
import type { DatosPerfil, PayloadJwt } from '../../compartido/api/tipos';
import { actualizarPerfil, traerPerfil } from './servicio';
import { validarPerfil } from './validacion';

export function Perfil({ usuario, onSalir }: { usuario: PayloadJwt; onSalir: () => void }) {
  const [perfil, setPerfil] = useState<DatosPerfil | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [intento, setIntento] = useState(0);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const guardado = useRef<AbortController | null>(null);
  const cancelar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    traerPerfil(controller.signal).then((datos) => {
      if (!controller.signal.aborted) setPerfil(datos);
    }).catch((fallo: unknown) => {
      if (!controller.signal.aborted) setError(mensajeDeError(fallo, 'No pudimos cargar tu perfil. Revisa tu conexión.'));
    }).finally(() => {
      if (!controller.signal.aborted) setCargando(false);
    });
    return () => controller.abort();
  }, [intento]);

  useEffect(() => () => guardado.current?.abort(), []);
  useEffect(() => {
    if (confirmarSalida) cancelar.current?.focus();
  }, [confirmarSalida]);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!perfil || guardando) return;
    const problema = validarPerfil(perfil);
    setError(problema);
    setAviso('');
    if (problema) return;
    const controller = new AbortController();
    guardado.current = controller;
    setGuardando(true);
    try {
      const actualizado = await actualizarPerfil(perfil, controller.signal);
      if (!controller.signal.aborted) {
        setPerfil(actualizado);
        setAviso('Tus datos se guardaron correctamente.');
      }
    } catch (fallo) {
      if (!controller.signal.aborted) setError(mensajeDeError(fallo, 'No pudimos guardar tus datos. Puedes volver a intentarlo.'));
    } finally {
      if (!controller.signal.aborted) setGuardando(false);
    }
  }

  return (
    <div className="perfil">
      <section className="tarjeta identidad">
        <div className="avatar" aria-hidden="true">{(perfil?.firstName || usuario.correo).slice(0, 1).toUpperCase()}</div>
        <div><h2>Tu cuenta</h2><p className="correo-cuenta">{usuario.correo}</p><span className="insignia">Cliente</span></div>
      </section>
      <form className="tarjeta formulario" onSubmit={guardar} aria-busy={cargando || guardando}>
        <h2>Datos personales</h2>
        <p>Estos datos se comparten con el portal. Tu correo no se modifica desde aquí.</p>
        {cargando && <p role="status">Cargando tu perfil…</p>}
        {perfil && (
          <fieldset disabled={guardando || cargando}>
            <label htmlFor="nombre">Nombre</label>
            <input id="nombre" name="firstName" autoComplete="given-name" required maxLength={100}
              value={perfil.firstName} onChange={(e) => setPerfil({ ...perfil, firstName: e.target.value })} />
            <label htmlFor="apellido">Apellido</label>
            <input id="apellido" name="lastName" autoComplete="family-name" required maxLength={100}
              value={perfil.lastName} onChange={(e) => setPerfil({ ...perfil, lastName: e.target.value })} />
            <label htmlFor="telefono">Teléfono</label>
            <input id="telefono" name="phoneNumber" type="tel" autoComplete="tel" required maxLength={20}
              value={perfil.phoneNumber} onChange={(e) => setPerfil({ ...perfil, phoneNumber: e.target.value })} />
          </fieldset>
        )}
        {error && <p className="aviso error" role="alert">{error}</p>}
        {aviso && <p className="aviso exito" role="status">{aviso}</p>}
        {perfil && <button className="boton principal" type="submit" disabled={guardando || cargando}>
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>}
        {!perfil && !cargando && <button className="boton secundario" type="button" onClick={() => {
          setError('');
          setCargando(true);
          setIntento((valor) => valor + 1);
        }}>Reintentar</button>}
      </form>
      <section className="tarjeta">
        <h2>Conexión</h2>
        <p className="url-servicio">{URL_API}</p>
        <p className="nota">La dirección se configura al generar la aplicación. Gestiona los avisos de pedidos en la sección superior.</p>
      </section>
      <section className="tarjeta">
        <h2>Sesión del dispositivo</h2>
        {confirmarSalida ? (
          <div role="group" aria-label="Confirmar cierre de sesión">
            <p>¿Quieres cerrar sesión? Tus datos guardados permanecerán en la cafetería.</p>
            <div className="acciones">
              <button ref={cancelar} className="boton secundario" onClick={() => setConfirmarSalida(false)}>Cancelar</button>
              <button className="boton peligro" onClick={onSalir}>Sí, cerrar sesión</button>
            </div>
          </div>
        ) : <button className="boton peligro" onClick={() => setConfirmarSalida(true)}>Cerrar sesión</button>}
      </section>
    </div>
  );
}
