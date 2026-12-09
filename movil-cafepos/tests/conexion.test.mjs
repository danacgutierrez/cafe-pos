import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { conLimiteDeEspera } from '../src/compartido/api/limiteDeEspera.ts';

test('una petición nativa que nunca responde termina por tiempo límite', async () => {
  let signal;
  const cliente = axios.create({
    timeout: 25,
    adapter: conLimiteDeEspera((config) => {
      signal = config.signal;
      return new Promise(() => {});
    }),
  });
  await assert.rejects(cliente.get('/auth/login'), (error) => {
    assert.equal(axios.isAxiosError(error), true);
    assert.equal(axios.isCancel(error), false);
    assert.equal(error.code, 'ECONNABORTED');
    return true;
  });
  assert.equal(signal.aborted, true);
});

test('cancelar una petición no se confunde con un fallo de conexión', async () => {
  const control = new AbortController();
  const cliente = axios.create({
    timeout: 1000,
    adapter: conLimiteDeEspera(() => new Promise(() => {})),
  });
  const peticion = cliente.get('/auth/yo', { signal: control.signal });
  control.abort();
  await assert.rejects(peticion, (error) => axios.isCancel(error));
});

test('una respuesta normal se conserva sin esperar al límite', async () => {
  const cliente = axios.create({
    timeout: 1000,
    adapter: conLimiteDeEspera(async (config) => ({
      config, data: { disponible: true }, status: 200, statusText: 'OK', headers: {},
    })),
  });
  assert.deepEqual((await cliente.get('/')).data, { disponible: true });
});

test('una respuesta tardía no convierte el fallo en éxito', async () => {
  let completar;
  const cliente = axios.create({
    timeout: 25,
    adapter: conLimiteDeEspera((config) => new Promise((resolve) => {
      completar = () => resolve({ config, data: 'tardía', status: 200, statusText: 'OK', headers: {} });
    })),
  });
  let exitos = 0;
  cliente.interceptors.response.use((respuesta) => { exitos++; return respuesta; });
  await assert.rejects(cliente.get('/'), { code: 'ECONNABORTED' });
  completar();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(exitos, 0);
});
