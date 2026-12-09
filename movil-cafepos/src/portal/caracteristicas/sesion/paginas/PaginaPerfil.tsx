// Figma 21 · Perfil: cabecera con monedero y pedidos, menú y edición de datos.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSesion } from '../contexto/SesionContext.tsx';
import { usePedidos } from '../../pedidos/hooks/usePedidos.ts';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Entrada } from '../../../compartido/componentes/Entrada.tsx';
import { dinero } from '../../../compartido/utilidades/formato.ts';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { traerMisPuntos } from '../../recompensas/servicios/recompensas.ts';
import {
  erroresDelServicio,
  mensajeDeError,
  type ErroresCampo,
} from '../../../compartido/api/errores.ts';

export default function PaginaPerfil() {
  const { usuario, perfil, cargandoPerfil, actualizarPerfil, salir } = useSesion();
  const idClient = usuario?.idClient;
  const pedidos = usePedidos().lista;
  const [puntos, setPuntos] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editando, setEditando] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [errores, setErrores] = useState<ErroresCampo>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    if (!idClient) {
      setPuntos(null);
      setCargando(false);
      return;
    }
    try {
      const puntosDelCliente = await traerMisPuntos(idClient);
      setPuntos(puntosDelCliente.balance);
    } catch (e) {
      setPuntos(null);
      setError(mensajeDeError(e, 'No se pudieron cargar tus puntos.'));
    } finally {
      setCargando(false);
    }
  }, [idClient]);

  useEffect(() => {
    // Cargar limpia el estado de la consulta anterior.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar();
  }, [cargar]);

  function empezarEdicion() {
    if (!perfil) return;
    setFirstName(perfil.firstName);
    setLastName(perfil.lastName);
    setPhoneNumber(perfil.phoneNumber);
    setErrores({});
    setErrorGeneral(null);
    setAviso(null);
    setEditando(true);
  }

  function cancelarEdicion() {
    setEditando(false);
    setErrores({});
    setErrorGeneral(null);
  }

  function validar(): ErroresCampo {
    const e: ErroresCampo = {};
    if (!firstName.trim()) e.firstName = 'Escribe tu nombre.';
    if (!lastName.trim()) e.lastName = 'Escribe tu apellido.';
    if (!phoneNumber.trim()) e.phoneNumber = 'Escribe tu teléfono.';
    else if (phoneNumber.trim().length > 20) {
      e.phoneNumber = 'El teléfono no puede tener más de 20 caracteres.';
    }
    return e;
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    setErrorGeneral(null);
    const locales = validar();
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    setEnviando(true);
    try {
      await actualizarPerfil({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phoneNumber: phoneNumber.trim(),
      });
      setEditando(false);
      setAviso('Tus datos se guardaron correctamente.');
    } catch (e) {
      const delServicio = erroresDelServicio(e, ['firstName', 'lastName', 'phoneNumber']);
      const mensaje = mensajeDeError(e, 'No se pudo guardar tu perfil.');
      // RN-51: el conflicto de teléfono llega como mensaje general.
      if (/tel[eé]fono/i.test(mensaje) && !delServicio.phoneNumber) {
        delServicio.phoneNumber = mensaje;
      }
      setErrores(delServicio);
      if (Object.keys(delServicio).length === 0) setErrorGeneral(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  function limpiar(campo: keyof ErroresCampo) {
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }));
  }

  if (!usuario) return null;
  if (cargando || cargandoPerfil) return <Cargando />;
  if (error) return <div className="pantalla"><MensajeError mensaje={error} onReintentar={() => void cargar()} /></div>;

  const nombreMostrado = perfil
    ? `${perfil.firstName} ${perfil.lastName}`.trim()
    : usuario.correo.split('@')[0];

  const iniciales = (perfil ? `${perfil.firstName.charAt(0)}${perfil.lastName.charAt(0)}` : usuario.correo.charAt(0)).toUpperCase();

  if (editando) {
    return (
      <form className="pantalla pantalla--con-pie" onSubmit={guardar} noValidate>
        <BarraSuperior titulo="Mis datos">
          <button type="button" className="enlace" onClick={cancelarEdicion} disabled={enviando}>Cancelar</button>
        </BarraSuperior>
        {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}
        <Entrada icono="persona" etiqueta="Nombre" error={errores.firstName}>
          <input value={firstName} maxLength={100} autoComplete="given-name" aria-invalid={Boolean(errores.firstName)}
            onChange={(e) => { setFirstName(e.target.value); limpiar('firstName'); }} />
        </Entrada>
        <Entrada icono="persona" etiqueta="Apellido" error={errores.lastName}>
          <input value={lastName} maxLength={100} autoComplete="family-name" aria-invalid={Boolean(errores.lastName)}
            onChange={(e) => { setLastName(e.target.value); limpiar('lastName'); }} />
        </Entrada>
        <Entrada icono="telefono" etiqueta="Teléfono" error={errores.phoneNumber}>
          <input type="tel" value={phoneNumber} maxLength={20} autoComplete="tel" aria-invalid={Boolean(errores.phoneNumber)}
            onChange={(e) => { setPhoneNumber(e.target.value); limpiar('phoneNumber'); }} />
        </Entrada>
        <p className="texto-ayuda">Tu correo ({usuario.correo}) no se puede cambiar.</p>
        <div className="pie-fijo">
          <BotonPrincipal type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar cambios'}</BotonPrincipal>
        </div>
      </form>
    );
  }

  return (
    <div className="pantalla">
      <BarraSuperior titulo="Perfil" />

      <section className="perfil-cabeza">
        <span className="avatar" aria-hidden="true">{iniciales}</span>
        <div>
          <h2>{nombreMostrado}</h2>
          <p>{usuario.correo}</p>
          <div className="perfil-cabeza__sellos">
            <span className="sello sello--azul">{puntos === null ? 'Sin monedero' : `${dinero(puntos, true)} monedero`}</span>
            <span className="sello sello--verde">{pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'}</span>
          </div>
        </div>
      </section>

      {aviso && <p className="aviso aviso--exito" role="status">{aviso}</p>}

      <nav className="tarjeta tarjeta--lista menu-lista" aria-label="Mi cuenta">
        <Link to="/pedidos"><Icono nombre="recibo" /> <span>Mis pedidos</span> <Icono nombre="adelante" tam={18} /></Link>
        <Link to="/recompensas?vista=historial"><Icono nombre="regalo" /> <span>Historial del monedero</span> <Icono nombre="adelante" tam={18} /></Link>
        <button type="button" onClick={empezarEdicion} disabled={!perfil}><Icono nombre="lapiz" /> <span>Editar mis datos</span> <Icono nombre="adelante" tam={18} /></button>
      </nav>

      <section className="tarjeta tarjeta--lista menu-lista">
        <div className="menu-lista__dato"><Icono nombre="telefono" /> <span>Teléfono</span> <small>{perfil?.phoneNumber ?? '—'}</small></div>
        <div className="menu-lista__dato"><Icono nombre="correo" /> <span>Correo</span> <small>{usuario.correo}</small></div>
      </section>

      <nav className="tarjeta tarjeta--lista menu-lista">
        <button type="button" className="menu-lista__peligro" onClick={salir}><Icono nombre="salir" /> <span>Cerrar sesión</span> <Icono nombre="adelante" tam={18} /></button>
      </nav>
    </div>
  );
}

