import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import type { Sesion } from '../../compartido/api/tipos';
import { mensajeDeError } from '../../compartido/api/errores';
import { validarSesion } from './servicio';

type Estado = 'verificando' | 'anonimo' | 'autenticado' | 'sin-conexion';

function limpiarSesion() {
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
}

export function useSesion() {
  const [estado, setEstado] = useState<Estado>(() => localStorage.getItem('token') ? 'verificando' : 'anonimo');
  const [usuario, setUsuario] = useState<Sesion['usuario'] | null>(null);
  const [aviso, setAviso] = useState('');
  const [intento, setIntento] = useState(0);
  const peticion = useRef<AbortController | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const controller = new AbortController();
    peticion.current = controller;
    if (token) {
      validarSesion(token, controller.signal).then((sesion) => {
        if (controller.signal.aborted) return;
        setUsuario(sesion.usuario);
        setEstado('autenticado');
        setAviso('');
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const esRed = axios.isAxiosError(error) && (!error.response || error.response.status >= 500);
        if (esRed) {
          setEstado('sin-conexion');
          setAviso('No se pudo contactar al servicio. Revisa tu conexión y vuelve a intentar.');
        } else {
          limpiarSesion();
          setUsuario(null);
          setEstado('anonimo');
          setAviso(error instanceof Error && !axios.isAxiosError(error)
            ? error.message : mensajeDeError(error, 'Tu sesión ya no es válida. Vuelve a entrar.'));
        }
      });
    }
    return () => controller.abort();
  }, [intento]);

  useEffect(() => {
    const terminar = () => {
      peticion.current?.abort();
      limpiarSesion();
      setUsuario(null);
      setEstado('anonimo');
      setAviso('Tu sesión terminó. Vuelve a entrar.');
    };
    window.addEventListener('sesion-terminada', terminar);
    return () => window.removeEventListener('sesion-terminada', terminar);
  }, []);

  function entrar(sesion: Sesion) {
    peticion.current?.abort();
    localStorage.setItem('token', sesion.token);
    // La identidad se mantiene en memoria y se vuelve a consultar al abrir.
    localStorage.removeItem('usuario');
    setUsuario(sesion.usuario);
    setAviso('');
    setEstado('autenticado');
  }

  function salir() {
    peticion.current?.abort();
    limpiarSesion();
    setUsuario(null);
    setEstado('anonimo');
    setAviso('Has cerrado sesión en este dispositivo.');
  }

  function reintentar() {
    setEstado('verificando');
    setIntento((valor) => valor + 1);
  }

  return { estado, usuario, aviso, entrar, salir, reintentar };
}
