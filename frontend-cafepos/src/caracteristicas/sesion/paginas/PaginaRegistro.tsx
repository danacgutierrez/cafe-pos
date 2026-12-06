import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSesion } from '../contexto/SesionContext.tsx';
import { Entrada } from '../../../compartido/componentes/Entrada.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { erroresDelServicio, mensajeDeError } from '../../../compartido/api/errores.ts';
import type { ErroresCampo } from '../../../compartido/api/errores.ts';

export default function PaginaRegistro() {
  const { registrar } = useSesion();
  const navegar = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState<ErroresCampo>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [verPassword, setVerPassword] = useState(false);

  function validar(): ErroresCampo {
    const e: ErroresCampo = {};
    if (!firstName.trim()) e.firstName = 'Escribe tu nombre.';
    if (!lastName.trim()) e.lastName = 'Escribe tu apellido.';
    if (!phoneNumber.trim()) e.phoneNumber = 'Escribe tu teléfono.';
    else if (phoneNumber.trim().length > 20) e.phoneNumber = 'El teléfono no puede tener más de 20 caracteres.';
    if (!correo.trim()) e.correo = 'Escribe tu correo.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) e.correo = 'Escribe un correo válido.';
    if (!password) e.password = 'Escribe tu contraseña.';
    else if (password.length < 8) e.password = 'La contraseña debe tener al menos 8 caracteres.';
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
      await registrar({
        correo: correo.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phoneNumber: phoneNumber.trim(),
      });
      navegar('/inicio', { replace: true });
    } catch (e) {
      const delServicio = erroresDelServicio(e, ['correo', 'password', 'firstName', 'lastName', 'phoneNumber']);
      const mensaje = mensajeDeError(e, 'No se pudo crear la cuenta.');
      // Los conflictos (correo/teléfono ya usados) también van junto al campo.
      if (/correo/i.test(mensaje) && !delServicio.correo) delServicio.correo = mensaje;
      if (/tel[eé]fono/i.test(mensaje) && !delServicio.phoneNumber) delServicio.phoneNumber = mensaje;
      setErrores(delServicio);
      if (Object.keys(delServicio).length === 0) setErrorGeneral(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  function limpiar(campo: keyof ErroresCampo) {
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }));
  }

  return (
    <div className="pantalla pantalla--acceso">
      <BarraSuperior atras={true} />
      <form className="acceso" onSubmit={enviar} noValidate>
        <img src="/logo.svg" alt="mima" className="acceso__logo" />
        <h1>Crea tu <em>cuenta</em></h1>
        <p className="acceso__bajada">Guarda tus favoritos y gana monedero con cada pedido.</p>
        {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}

        <div className="dos-columnas">
          <Entrada icono="persona" etiqueta="Nombre" error={errores.firstName}>
            <input placeholder="Nombre" autoComplete="given-name" value={firstName} aria-invalid={Boolean(errores.firstName)}
              onChange={(e) => { setFirstName(e.target.value); limpiar('firstName'); }} />
          </Entrada>
          <Entrada icono="persona" etiqueta="Apellido" error={errores.lastName}>
            <input placeholder="Apellido" autoComplete="family-name" value={lastName} aria-invalid={Boolean(errores.lastName)}
              onChange={(e) => { setLastName(e.target.value); limpiar('lastName'); }} />
          </Entrada>
        </div>

        <Entrada icono="correo" etiqueta="Correo electrónico" error={errores.correo}>
          <input type="email" placeholder="Correo electrónico" autoComplete="email" value={correo}
            aria-invalid={Boolean(errores.correo)}
            onChange={(e) => { setCorreo(e.target.value); limpiar('correo'); }} />
        </Entrada>

        <Entrada icono="telefono" etiqueta="Teléfono" error={errores.phoneNumber}>
          <input type="tel" placeholder="Teléfono" autoComplete="tel" value={phoneNumber} maxLength={20}
            aria-invalid={Boolean(errores.phoneNumber)}
            onChange={(e) => { setPhoneNumber(e.target.value); limpiar('phoneNumber'); }} />
        </Entrada>

        <Entrada
          icono="candado"
          etiqueta="Contraseña (8 caracteres o más)"
          error={errores.password}
          extra={
            <button type="button" className="icono-boton" aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={verPassword} onClick={() => setVerPassword(!verPassword)}>
              <Icono nombre="ojo" tam={18} />
            </button>
          }
        >
          <input type={verPassword ? 'text' : 'password'} placeholder="Contraseña (8 o más)" autoComplete="new-password" value={password}
            aria-invalid={Boolean(errores.password)}
            onChange={(e) => { setPassword(e.target.value); limpiar('password'); }} />
        </Entrada>

        <BotonPrincipal type="submit" disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear cuenta'}
        </BotonPrincipal>
        <p className="acceso__pie">¿Ya tienes cuenta? <Link to="/entrar">Inicia sesión</Link></p>
      </form>
    </div>
  );
}
