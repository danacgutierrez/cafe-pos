import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useSesion as useSesionMovil } from '../../../../caracteristicas/sesion/useSesion.ts';
import * as servicio from '../servicios/sesion.ts';
import { useCarrito } from '../../carrito/estado/carrito.ts';
import { usePedidos } from '../../pedidos/estado/pedidos.ts';
import type { DatosRegistro } from '../servicios/sesion.ts';
import type { PayloadJwt, DatosPerfil, ActualizarPerfilDto } from '../../../compartido/api/tipos.ts';

interface ValorSesion {
  usuario: PayloadJwt | null;
  perfil: DatosPerfil | null;
  cargandoPerfil: boolean;
  entrar: (correo: string, password: string) => Promise<void>;
  registrar: (datos: DatosRegistro) => Promise<void>;
  actualizarPerfil: (datos: ActualizarPerfilDto) => Promise<DatosPerfil>;
  salir: () => void;
  aviso: string | null;
  descartarAviso: () => void;
}

const SesionContext = createContext<ValorSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const sesion = useSesionMovil();
  const navegar = useNavigate();
  const [perfil, setPerfil] = useState<DatosPerfil | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(false);
  const [avisoDescartado, setAvisoDescartado] = useState('');

  useEffect(() => {
    if (!sesion.usuario) {
      // No conservar datos de perfil de una sesión anterior.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPerfil(null);
      setCargandoPerfil(false);
      return;
    }
    const control = new AbortController();
    setPerfil(null);
    setCargandoPerfil(true);
    void servicio.traerPerfil(control.signal)
      .then((datos) => { if (!control.signal.aborted) setPerfil(datos); })
      .catch(() => { /* El perfil puede reintentarse desde su pantalla. */ })
      .finally(() => { if (!control.signal.aborted) setCargandoPerfil(false); });
    return () => control.abort();
  }, [sesion.usuario]);

  useEffect(() => {
    if (sesion.estado === 'anonimo') {
      useCarrito.getState().vaciar();
      usePedidos.getState().vaciar();
    }
  }, [sesion.estado]);

  async function entrar(correo: string, password: string) {
    sesion.entrar(await servicio.entrar(correo, password));
    setAvisoDescartado('');
  }

  async function registrar(datos: DatosRegistro) {
    sesion.entrar(await servicio.registrar(datos));
    setAvisoDescartado('');
  }

  async function actualizarPerfil(datos: ActualizarPerfilDto) {
    const actualizado = await servicio.actualizarPerfil(datos);
    setPerfil(actualizado);
    return actualizado;
  }

  function salir() {
    sesion.salir();
    useCarrito.getState().vaciar();
    usePedidos.getState().vaciar();
    setPerfil(null);
    navegar('/entrar', { replace: true });
  }

  if (sesion.estado === 'verificando' || sesion.estado === 'sin-conexion') {
    return <div className="app">
      <section className="pantalla pantalla--centrada" aria-live="polite">
        <h1>{sesion.estado === 'verificando' ? 'Validando tu sesión' : 'No pudimos validar tu sesión'}</h1>
        <p>{sesion.estado === 'verificando' ? 'Estamos comprobando tu acceso con la cafetería.' : sesion.aviso}</p>
        {sesion.estado === 'sin-conexion' && <>
          <button className="boton-principal" onClick={sesion.reintentar}>Reintentar</button>
          <button className="enlace" onClick={salir}>Usar otra cuenta</button>
        </>}
      </section>
    </div>;
  }

  return <SesionContext value={{
    usuario: sesion.usuario, perfil, cargandoPerfil, entrar, registrar, actualizarPerfil, salir,
    aviso: sesion.aviso && sesion.aviso !== avisoDescartado ? sesion.aviso : null,
    descartarAviso: () => setAvisoDescartado(sesion.aviso),
  }}>{children}</SesionContext>;
}

// El contexto comparte las acciones de sesión con todas las pantallas del portal.
// eslint-disable-next-line react-refresh/only-export-components
export function useSesion() {
  const valor = useContext(SesionContext);
  if (!valor) throw new Error('useSesion() requiere <ProveedorSesion>');
  return valor;
}
