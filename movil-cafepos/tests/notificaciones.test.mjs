import test from 'node:test';
import assert from 'node:assert/strict';
import { comprobarAvisos, crearDetectorPreparacion, crearDetectorReady, crearDetectorEntregas } from '../src/caracteristicas/notificaciones/servicio.ts';

const pedido = { id: 42, idClient: 5, status: 'READY', deliveryMode: 'PICKUP' };
function memoria() {
  const datos = new Map();
  return { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) };
}

test('preparación: avisa solo del IN_PROGRESS propio, una vez incluso tras remontar', async () => {
  const almacen = memoria();
  const emitidos = [];
  const emitir = async (p) => { emitidos.push(p.id); };
  const detectar = crearDetectorPreparacion('preparacion:5', almacen, emitir);
  await detectar(['PENDING', 'READY', 'COMPLETED', 'CANCELLED', 'REJECTED'].map((status, id) => ({ ...pedido, id, status })), 5);
  await detectar([{ ...pedido, status: 'IN_PROGRESS', idClient: 6 }], 5);
  assert.deepEqual(emitidos, []);
  const preparando = { ...pedido, status: 'IN_PROGRESS' };
  await detectar([preparando, preparando], 5);
  await detectar([preparando], 5);
  await crearDetectorPreparacion('preparacion:5', almacen, emitir)([preparando], 5);
  assert.deepEqual(emitidos, [42]);
});

test('preparación: detecta aceptación posterior a pendiente sin duplicar consultas concurrentes', async () => {
  const almacen = memoria();
  const emitidos = [];
  const emitir = async (p) => { emitidos.push(p.id); };
  const detectar = crearDetectorPreparacion('preparacion:5', almacen, emitir);
  await detectar([{ ...pedido, status: 'PENDING' }], 5);
  const preparando = { ...pedido, status: 'IN_PROGRESS' };
  await Promise.all([
    detectar([preparando], 5),
    detectar([preparando], 5),
    crearDetectorPreparacion('preparacion:5', almacen, emitir)([preparando], 5),
  ]);
  assert.deepEqual(emitidos, [42]);
});

test('preparación, listo y entrega tienen reservas independientes para el mismo pedido', async () => {
  const almacen = memoria();
  const emitidos = [];
  const preparacion = crearDetectorPreparacion('preparacion:5', almacen, async () => { emitidos.push('IN_PROGRESS'); });
  const listo = crearDetectorReady('listo:5', almacen, async () => { emitidos.push('READY'); });
  const entrega = crearDetectorEntregas('entrega:5', almacen, async () => { emitidos.push('COMPLETED'); });
  await entrega([{ ...pedido, status: 'PENDING' }], 5);
  await preparacion([{ ...pedido, status: 'IN_PROGRESS' }], 5);
  await listo([pedido], 5);
  await entrega([{ ...pedido, status: 'COMPLETED' }], 5);
  assert.deepEqual(emitidos, ['IN_PROGRESS', 'READY', 'COMPLETED']);
});

test('preparación: aísla servicio y cuenta y respeta la sesión abandonada', async () => {
  const almacen = memoria();
  let total = 0;
  const emitir = async () => { total++; };
  const preparando = { ...pedido, status: 'IN_PROGRESS' };
  for (const [clave, idClient] of [['api1:5', 5], ['api2:5', 5], ['api1:6', 6]]) {
    await crearDetectorPreparacion(clave, almacen, emitir)([{ ...preparando, idClient }], idClient);
  }
  await crearDetectorPreparacion('otra:5', almacen, emitir)([preparando], 5, () => false);
  assert.equal(total, 3);
});

test('preparación: los fallos se propagan sin reemitir y no avisa sin almacenamiento', async () => {
  let total = 0;
  const preparando = { ...pedido, status: 'IN_PROGRESS' };
  const detectar = crearDetectorPreparacion('preparacion:5', memoria(), async () => { total++; throw new Error('plugin'); });
  await assert.rejects(detectar([preparando], 5), /plugin/);
  await detectar([preparando], 5);
  assert.equal(total, 1);
  const sinAlmacenamiento = crearDetectorPreparacion('preparacion:5', {
    getItem: () => null, setItem: () => { throw new Error('almacenamiento'); },
  }, async () => assert.fail('No emitir sin reserva'));
  await assert.rejects(sinAlmacenamiento([preparando], 5), /almacenamiento/);
});

test('solo detecta READY propio, incluyendo primera consulta, sin duplicar lecturas ni remontajes', async () => {
  const almacen = memoria();
  const emitidos = [];
  const emitir = async (p) => { emitidos.push(p.id); };
  const detectar = crearDetectorReady('api:5', almacen, emitir);
  await detectar([{ ...pedido, status: 'IN_PROGRESS' }, { ...pedido, id: 3, idClient: 6 }], 5);
  await detectar([pedido, pedido], 5);
  await detectar([pedido], 5);
  await crearDetectorReady('api:5', almacen, emitir)([pedido], 5);
  assert.deepEqual(emitidos, [42]);
});

test('consultas concurrentes y detectores distintos comparten la reserva persistida', async () => {
  const almacen = memoria();
  let total = 0;
  const emitir = async () => { total++; };
  await Promise.all([
    crearDetectorReady('api:5', almacen, emitir)([pedido], 5),
    crearDetectorReady('api:5', almacen, emitir)([pedido], 5),
  ]);
  assert.equal(total, 1);
});

test('separa servicio y cuenta', async () => {
  const almacen = memoria();
  let total = 0;
  const emitir = async () => { total++; };
  for (const clave of ['api1:5', 'api2:5', 'api1:6']) {
    const idClient = clave.endsWith('6') ? 6 : 5;
    await crearDetectorReady(clave, almacen, emitir)([{ ...pedido, idClient }], idClient);
  }
  assert.equal(total, 3);
});

test('fallo nativo se propaga sin reemitir automáticamente un aviso ambiguo', async () => {
  let total = 0;
  const detectar = crearDetectorReady('api:5', memoria(), async () => { total++; throw new Error('plugin'); });
  await assert.rejects(detectar([pedido], 5), /plugin/);
  await detectar([pedido], 5);
  assert.equal(total, 1);
});

test('almacenamiento inaccesible no emite y propaga fallo para alternativa visible', async () => {
  const detectar = crearDetectorReady('api:5', {
    getItem: () => null, setItem: () => { throw new Error('sin almacenamiento'); },
  }, async () => assert.fail('No debe emitir sin reserva'));
  await assert.rejects(detectar([pedido], 5), /almacenamiento/);
});

test('no emite tras abandonar la sesión y en web reporta capacidad no disponible', async () => {
  await crearDetectorReady('api:5', memoria(), async () => assert.fail('Sesión cerrada'))([pedido], 5, () => false);
  assert.equal(await comprobarAvisos(), 'no-disponible');
  assert.equal(await comprobarAvisos(true), 'no-disponible');
});

test('permisos: no solicita al consultar; acepta concesión, rechazo y fallas sin lanzar', async () => {
  let solicitudes = 0;
  const capacidad = {
    disponible: () => true,
    comprobar: async () => ({ display: 'prompt' }),
    solicitar: async () => { solicitudes++; return { display: 'granted' }; },
  };
  assert.equal(await comprobarAvisos(false, capacidad), 'pendiente');
  assert.equal(solicitudes, 0);
  assert.equal(await comprobarAvisos(true, capacidad), 'disponible');
  assert.equal(solicitudes, 1);
  capacidad.solicitar = async () => ({ display: 'denied' });
  assert.equal(await comprobarAvisos(true, capacidad), 'denegado');
  capacidad.comprobar = async () => { throw new Error('plugin desconectado'); };
  assert.equal(await comprobarAvisos(false, capacidad), 'error');
  capacidad.comprobar = async () => ({ display: 'prompt' });
  capacidad.solicitar = async () => { throw new Error('fallo de permiso'); };
  assert.equal(await comprobarAvisos(true, capacidad), 'error');
});

test('entregas: no avisa del historial inicial y notifica una nueva entrega propia una sola vez', async () => {
  const emitidos = [];
  const almacen = memoria();
  const detectar = crearDetectorEntregas('entregas:5', almacen, async (p) => { emitidos.push(p.id); });
  await detectar([{ ...pedido, id: 1, status: 'COMPLETED' }, pedido], 5);
  assert.deepEqual(emitidos, []);
  await detectar([
    { ...pedido, id: 1, status: 'COMPLETED' },
    { ...pedido, status: 'COMPLETED' },
    { ...pedido, id: 3, idClient: 6, status: 'COMPLETED' },
  ], 5);
  await detectar([{ ...pedido, status: 'COMPLETED' }], 5);
  assert.deepEqual(emitidos, [42]);
  await crearDetectorEntregas('entregas:5', almacen, async () => assert.fail('No repetir tras reinicio'))([{ ...pedido, status: 'COMPLETED' }], 5);
});

test('listo y entregado generan avisos independientes para el mismo pedido', async () => {
  const almacen = memoria();
  const emitidos = [];
  const listo = crearDetectorReady('listo:5', almacen, async () => { emitidos.push('READY'); });
  const entrega = crearDetectorEntregas('entrega:5', almacen, async () => { emitidos.push('COMPLETED'); });
  await entrega([pedido], 5);
  await listo([pedido], 5);
  await entrega([{ ...pedido, status: 'COMPLETED' }], 5);
  assert.deepEqual(emitidos, ['READY', 'COMPLETED']);
});

test('entregas: reserva persistente evita duplicados concurrentes y respeta cierre de sesión', async () => {
  const almacen = memoria();
  let total = 0;
  const detectar = crearDetectorEntregas('entrega:5', almacen, async () => { total++; });
  await detectar([pedido], 5);
  const entregado = { ...pedido, status: 'COMPLETED' };
  await Promise.all([detectar([entregado], 5), detectar([entregado], 5)]);
  await detectar([{ ...entregado, id: 9 }], 5, () => false);
  assert.equal(total, 1);
});

test('entregas: el fallo nativo se propaga sin reemitir una notificación ambigua', async () => {
  let total = 0;
  const detectar = crearDetectorEntregas('entrega:5', memoria(), async () => { total++; throw new Error('plugin'); });
  await detectar([pedido], 5);
  await assert.rejects(detectar([{ ...pedido, status: 'COMPLETED' }], 5), /plugin/);
  await detectar([{ ...pedido, status: 'COMPLETED' }], 5);
  assert.equal(total, 1);
});
