import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../src/compartido/api/api.ts';
import { api as apiPortal } from '../src/portal/compartido/api/api.ts';
import { entrar, registrar } from '../src/portal/caracteristicas/sesion/servicios/sesion.ts';
import { usePedidos } from '../src/portal/caracteristicas/pedidos/estado/pedidos.ts';
import { ETIQUETAS_ESTADO } from '../src/portal/compartido/componentes/estados.ts';

const cliente = { sub: 1, correo: 'cliente@example.com', rol: 'client', idClient: 5 };
const respuesta = (config, data) => ({ config, data: { data, meta: {} }, status: 200, statusText: 'OK', headers: {} });

beforeEach(() => {
  const almacenamiento = new Map();
  globalThis.localStorage = {
    getItem: (clave) => almacenamiento.get(clave) ?? null,
    setItem: (clave, valor) => almacenamiento.set(clave, valor),
    removeItem: (clave) => almacenamiento.delete(clave),
  };
  globalThis.window = { dispatchEvent() {} };
  usePedidos.getState().vaciar();
});

test('el portal usa el mismo cliente HTTP móvil y reconoce pedidos rechazados', () => {
  assert.equal(apiPortal, api);
  assert.equal(ETIQUETAS_ESTADO.REJECTED, 'Rechazado');
});

test('el acceso del portal valida el token nuevo aunque exista uno anterior', async () => {
  localStorage.setItem('token', 'anterior');
  api.defaults.adapter = async (config) => {
    if (config.url === '/auth/yo') {
      assert.equal(config.headers.Authorization, 'Bearer nuevo');
      return respuesta(config, cliente);
    }
    return respuesta(config, { access_token: 'nuevo' });
  };
  assert.deepEqual(await entrar(cliente.correo, 'clave'), { token: 'nuevo', usuario: cliente });
});

test('el registro del portal comprueba el rol antes de permitir una sesión', async () => {
  api.defaults.adapter = async (config) => respuesta(config,
    config.url === '/auth/registro' ? { access_token: 'nuevo' } : { ...cliente, rol: 'staff' });
  await assert.rejects(registrar({ correo: cliente.correo, password: 'clave' }), /para clientes/);
  assert.equal(localStorage.getItem('token'), null);
});

test('el historial del portal descarta pedidos ajenos', async () => {
  api.defaults.adapter = async (config) => respuesta(config, [
    { id: 1, idClient: 5 }, { id: 2, idClient: 9 },
  ]);
  await usePedidos.getState().cargar(5);
  assert.deepEqual(usePedidos.getState().lista.map((p) => p.id), [1]);
});

test('cerrar sesión impide que una respuesta tardía recupere el historial anterior', async () => {
  let completar;
  let iniciada;
  const inicio = new Promise((resolver) => { iniciada = resolver; });
  api.defaults.adapter = (config) => {
    iniciada();
    return new Promise((resolver) => { completar = () => resolver(respuesta(config, [{ id: 1, idClient: 5 }])); });
  };
  const carga = usePedidos.getState().cargar(5);
  await inicio;
  usePedidos.getState().vaciar();
  completar();
  await carga;
  assert.deepEqual(usePedidos.getState().lista, []);
});
