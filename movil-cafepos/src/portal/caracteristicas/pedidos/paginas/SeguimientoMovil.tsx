import { Link, useLocation, useParams } from 'react-router';
import { useSeguimiento } from '../../../SeguimientoNativo.tsx';
import { PaginaSeguimiento } from '../../../../caracteristicas/pedidos/PaginaSeguimiento.tsx';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { enCurso } from '../../../../caracteristicas/pedidos/modelo.ts';

export default function SeguimientoMovil() {
  const { id } = useParams();
  const datos = useSeguimiento();
  const { state } = useLocation();
  const pedido = datos.lista.find((p) => p.id === Number(id));
  const origen = state?.origen === '/historial' || (pedido && !enCurso(pedido)) ? '/historial' : '/seguimiento';
  return <div className="pantalla seguimiento-anterior">
    <Link to={origen} className="enlace">← Volver a {origen === '/historial' ? 'historial' : 'seguimiento'}</Link>
    <button className="boton boton--borde" onClick={datos.actualizar} disabled={datos.cargando || datos.enviando !== null}>
      {datos.cargando ? 'Actualizando…' : 'Actualizar pedido'}
    </button>
    <p className="texto-ayuda" role="status">Consulta automática cada 15 segundos con la app activa.
      {datos.actualizado && ` Actualizado: ${datos.actualizado.toLocaleTimeString('es-MX')}.`}
    </p>
    {datos.error && <MensajeError mensaje={datos.error} onReintentar={datos.actualizar} />}
    {datos.error && datos.actualizado && <p className="aviso">Los datos son de la última consulta exitosa y pueden haber cambiado.</p>}
    {datos.avisoCatalogo && <p className="aviso">{datos.avisoCatalogo}</p>}
    {datos.cargando && !pedido && <Cargando texto="Buscando tu pedido…" />}
    {!datos.cargando && !datos.error && !pedido && <Vacio icono="buscar" titulo="Pedido no disponible" texto="No encontramos ese pedido entre los de tu cuenta." />}
    {pedido && <PaginaSeguimiento pedido={pedido} catalogo={datos.catalogo} productos={datos.productos}
      deshabilitado={Boolean(datos.error) || datos.cargando} enviando={datos.enviando !== null}
      errorLlegada={datos.idLlegada === pedido.id ? datos.errorLlegada : ''}
      onLlegada={() => { if (!datos.error && !datos.cargando) void datos.yaLlegue(pedido.id); }} />}
  </div>;
}
