import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError, CanceledError } from 'axios';
import { api } from '../src/compartido/api/api.ts';
import { iniciarSesion, validarSesion, traerPerfil, actualizarPerfil } from '../src/caracteristicas/sesion/servicio.ts';
import { esCliente, validarAcceso, validarPerfil } from '../src/caracteristicas/sesion/validacion.ts';
import { leerDestino } from '../src/compartido/navegacion.ts';

const almacenamiento = new Map();
const eventos = [];
const cliente = { sub: 1, correo: 'cliente@example.com', rol: 'client', idClient: 5 };
const perfil = { id: 5, firstName: 'Ana', lastName: 'López', phoneNumber: '6441234567', loyaltyBalance: 0 };

beforeEach(() => {
  almacenamiento.clear();
  eventos.length = 0;
  globalThis.localStorage = {
    getItem: (clave) => almacenamiento.get(clave) ?? null,
    setItem: (clave, valor) => almacenamiento.set(clave, valor),
    removeItem: (clave) => almacenamiento.delete(clave),
  };
  globalThis.window = { dispatchEvent: (evento) => eventos.push(evento.type) };
});

function responder(config, data) {
  return { config, data, status: 200, statusText: 'OK', headers: {} };
}

test('valida correo y contraseña sin imponer una longitud nueva al login', () => {
  assert.ok(validarAcceso('incorrecto', 'clave'));
  assert.ok(validarAcceso(cliente.correo, ''));
  assert.equal(validarAcceso(` ${cliente.correo} `, 'a'), '');
});

test('solo admite clientes con idClient válido', () => {
  assert.equal(esCliente(cliente), true);
  for (const usuario of [
    null, {}, { ...cliente, correo: undefined },
    { ...cliente, rol: 'staff' }, { ...cliente, rol: 'admin' },
    { ...cliente, idClient: null }, { ...cliente, idClient: 0 },
  ]) assert.equal(esCliente(usuario), false);
});

test('valida el perfil conforme a los límites del backend', () => {
  assert.equal(validarPerfil(perfil), '');
  assert.ok(validarPerfil({ ...perfil, firstName: '   ' }));
  assert.ok(validarPerfil({ ...perfil, lastName: 'a'.repeat(101) }));
  assert.ok(validarPerfil({ ...perfil, phoneNumber: '1'.repeat(21) }));
});

test('navegación acepta destinos conocidos y normaliza desconocidos', () => {
  assert.equal(leerDestino('#/perfil'), 'perfil');
  assert.equal(leerDestino('#/historial'), 'historial');
  assert.equal(leerDestino('#/admin'), 'inicio');
  assert.equal(leerDestino(''), 'inicio');
});

test('login envía el DTO y valida la identidad sin persistir la contraseña ni el token', async () => {
  const llamadas = [];
  api.defaults.adapter = async (config) => {
    llamadas.push(config);
    return responder(config, {
      data: config.url === '/auth/login' ? { access_token: 'token-prueba' } : cliente,
      meta: {},
    });
  };
  assert.deepEqual(await iniciarSesion(` ${cliente.correo} `, 'secreta'), { token: 'token-prueba', usuario: cliente });
  assert.deepEqual(JSON.parse(llamadas[0].data), { correo: cliente.correo, password: 'secreta' });
  assert.equal(llamadas[1].headers.Authorization, 'Bearer token-prueba');
  assert.equal(almacenamiento.size, 0);
});

test('rechaza acceso de personal aunque el login haya sido correcto', async () => {
  api.defaults.adapter = async (config) => responder(config, { ...cliente, rol: 'staff' });
  await assert.rejects(validarSesion('token-personal'), /para clientes/);
});

test('perfil lee /clients/me y actualiza solo los campos permitidos, con JWT', async () => {
  localStorage.setItem('token', 'token-cliente');
  const llamadas = [];
  api.defaults.adapter = async (config) => {
    llamadas.push(config);
    return responder(config, perfil);
  };
  assert.deepEqual(await traerPerfil(), perfil);
  await actualizarPerfil({ ...perfil, firstName: ' Ana ', idClient: 999, correo: 'otro@example.com' });
  assert.equal(llamadas[0].url, '/clients/me');
  assert.equal(llamadas[1].method, 'patch');
  assert.equal(llamadas[1].headers.Authorization, 'Bearer token-cliente');
  assert.deepEqual(JSON.parse(llamadas[1].data), { firstName: 'Ana', lastName: 'López', phoneNumber: '6441234567' });
});

test('401 protegido elimina la sesión y emite el evento para volver al acceso', async () => {
  localStorage.setItem('token', 'caducado');
  localStorage.setItem('usuario', '{}');
  api.defaults.adapter = async (config) => {
    throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { ...responder(config, {}), status: 401 });
  };
  await assert.rejects(traerPerfil());
  assert.equal(localStorage.getItem('token'), null);
  assert.equal(localStorage.getItem('usuario'), null);
  assert.ok(eventos.includes('sesion-terminada'));
});

test('401 de login no se confunde con expiración de sesión', async () => {
  api.defaults.adapter = async (config) => {
    throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { ...responder(config, {}), status: 401 });
  };
  await assert.rejects(iniciarSesion(cliente.correo, 'incorrecta'));
  assert.equal(eventos.includes('sesion-terminada'), false);
});

test('fallas de red se propagan sin borrar el token; cancelar no indica backend caído', async () => {
  localStorage.setItem('token', 'conservado');
  api.defaults.adapter = async (config) => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); };
  await assert.rejects(traerPerfil());
  assert.equal(localStorage.getItem('token'), 'conservado');
  assert.ok(eventos.includes('backend-caido'));
  eventos.length = 0;
  api.defaults.adapter = async () => { throw new CanceledError(); };
  await assert.rejects(traerPerfil());
  assert.equal(eventos.includes('backend-caido'), false);
});
