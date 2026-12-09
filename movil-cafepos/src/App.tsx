import { HashRouter } from 'react-router';
import Portal from './portal/app/App.tsx';
import { ProveedorSesion } from './portal/caracteristicas/sesion/contexto/SesionContext.tsx';
import './portal/index.css';
import './portal/movil.css';

export default function App() {
  return <HashRouter>
    <ProveedorSesion>
      <Portal />
    </ProveedorSesion>
  </HashRouter>;
}
