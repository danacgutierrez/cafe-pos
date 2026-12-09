import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSesion } from './caracteristicas/sesion/contexto/SesionContext.tsx';
import { usePedidos } from '../caracteristicas/pedidos/usePedidos.ts';
import { AvisosPedidos } from '../caracteristicas/notificaciones/AvisosPedidos.tsx';

const ContextoSeguimiento = createContext<ReturnType<typeof usePedidos> | null>(null);

function SeguimientoCliente({ idClient, children }: { idClient: number; children: ReactNode }) {
  const datos = usePedidos(idClient);
  return <ContextoSeguimiento value={datos}>{children}</ContextoSeguimiento>;
}

export function ProveedorSeguimiento({ children }: { children: ReactNode }) {
  const { usuario } = useSesion();
  return usuario?.idClient
    ? <SeguimientoCliente key={usuario.idClient} idClient={usuario.idClient}>{children}</SeguimientoCliente>
    : <ContextoSeguimiento value={null}>{children}</ContextoSeguimiento>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSeguimiento() {
  const datos = useContext(ContextoSeguimiento);
  if (!datos) throw new Error('El seguimiento requiere una sesión de cliente.');
  return datos;
}

export function SeguimientoNativo() {
  const datos = useContext(ContextoSeguimiento);
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const abrirPedido = useCallback((id: number) => navegar(`/pedidos/${id}`), [navegar]);
  if (!datos || !usuario?.idClient) return null;
  // Una única consulta alimenta seguimiento, historial y avisos durante la sesión.
  return <div className="avisos-moviles" hidden={!['/perfil', '/seguimiento', '/historial', '/pedidos'].includes(pathname)}>
    <AvisosPedidos lista={datos.lista} pedidosCargados={Boolean(datos.actualizado)} idClient={usuario.idClient} onAbrirPedido={abrirPedido} />
  </div>;
}
