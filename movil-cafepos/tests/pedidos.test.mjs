import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { api } from '../src/compartido/api/api.ts';
import { traerMisPedidos, avisarLlegada } from '../src/caracteristicas/pedidos/servicio.ts';
import { enCurso, pedidosPropios, puedeAvisarLlegada } from '../src/caracteristicas/pedidos/modelo.ts';
import { leerDestino } from '../src/compartido/navegacion.ts';

const pedido = { id: 1, idClient: 5, status: 'PENDING', deliveryMode: 'PICKUP', arrivedAt: null, createdAt: '2026-12-01T12:00:00Z' };
beforeEach(() => {
  globalThis.localStorage = { getItem: () => 'token-cliente', removeItem: () => {} };
  globalThis.window = { dispatchEvent: () => {} };
});
const respuesta = (config, data) => ({ config, data, status: 200, statusText: 'OK', headers: {} });

test('activos e historial incluyen los seis estados reales del servicio', () => {
  for (const status of ['PENDING', 'IN_PROGRESS', 'READY']) assert.equal(enCurso({ ...pedido, status }), true);
  for (const status of ['COMPLETED', 'CANCELLED', 'REJECTED']) assert.equal(enCurso({ ...pedido, status }), false);
});

test('filtra la propiedad y ordena del más reciente al más antiguo sin mutar la respuesta', () => {
  const lista = [pedido, { ...pedido, id: 2, idClient: 6 }, { ...pedido, id: 3, createdAt: '2026-12-02T12:00:00Z' }];
  assert.deepEqual(pedidosPropios(lista, 5).map((p) => p.id), [3, 1]);
  assert.equal(lista[0], pedido);
  assert.deepEqual(pedidosPropios([], 5), []);
});

test('llegada solo en activos para recoger y sin confirmación previa', () => {
  for (const status of ['PENDING', 'IN_PROGRESS', 'READY']) assert.equal(puedeAvisarLlegada({ ...pedido, status }), true);
  for (const status of ['COMPLETED', 'CANCELLED', 'REJECTED']) assert.equal(puedeAvisarLlegada({ ...pedido, status }), false);
  assert.equal(puedeAvisarLlegada({ ...pedido, deliveryMode: 'DELIVERY' }), false);
  assert.equal(puedeAvisarLlegada({ ...pedido, arrivedAt: '2026-12-01T12:30:00Z' }), false);
});

test('detalle conserva la sección de navegación', () => {
  assert.equal(leerDestino('#/historial?pedido=1'), 'historial');
  assert.equal(leerDestino('#/inicio?pedido=1'), 'inicio');
});

test('consulta propia con JWT, sin enviar idClient y desempaquetando el sobre', async () => {
  api.defaults.adapter = async (config) => {
    assert.equal(config.url, '/orders/mine');
    assert.equal(config.headers.Authorization, 'Bearer token-cliente');
    assert.equal(config.params, undefined);
    return respuesta(config, { data: [pedido], meta: {} });
  };
  assert.deepEqual(await traerMisPedidos(), [pedido]);
});

test('avisa al mismo servicio sin permitir cambiar el dueño en el cuerpo', async () => {
  const confirmacion = { id: 1, arrivedAt: '2026-12-01T12:30:00Z' };
  api.defaults.adapter = async (config) => {
    assert.equal(config.url, '/orders/1/arrived');
    assert.equal(config.method, 'post');
    assert.equal(config.data, undefined);
    assert.equal(config.headers.Authorization, 'Bearer token-cliente');
    return respuesta(config, { data: confirmacion, meta: {} });
  };
  assert.deepEqual(await avisarLlegada(1), confirmacion);
});

test('errores de consulta y llegada se propagan para mostrar reintento, no éxito falso', async () => {
  for (const status of [403, 404, 409, 500]) {
    api.defaults.adapter = async (config) => {
      throw new AxiosError('Error', 'ERR_BAD_REQUEST', config, null, { ...respuesta(config, {}), status });
    };
    await assert.rejects(traerMisPedidos());
    await assert.rejects(avisarLlegada(1));
  }
});

test('se puede cancelar una consulta al abandonar la sesión', async () => {
  const control = new AbortController();
  control.abort();
  api.defaults.adapter = async () => { assert.fail('No debe consultar con una señal cancelada'); };
  await assert.rejects(traerMisPedidos(control.signal), /canceled/i);
});
