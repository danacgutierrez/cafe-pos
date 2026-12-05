import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { DominioExceptionFilter } from '../src/comun/filtros/dominio.filter';
import { SobreInterceptor } from '../src/comun/interceptores/sobre.interceptor';
import { fechaDelNegocio, inicioDiaNegocio, siguienteDiaNegocio } from '../src/comun/fechas-negocio';

// HTTP real + Prisma real. No mocks, seed ni cambios a registros existentes.
describe('Administrador HU 1–8 · MySQL real', () => {
  const prefix = `TEST-ADMIN-${randomUUID().slice(0, 8)}`;
  const password = 'Pruebas2026!';
  const today = fechaDelNegocio();
  let app: INestApplication;
  let db: PrismaService;
  let location: number;
  let otherLocation: number;
  let adminId: number;
  let clientId: number;
  let typeId: number;
  let flavorId: number;
  let adminToken: string;
  let staffToken: string;
  let clientToken: string;
  let sequence = 0;

  const api = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${adminToken}` });
  const range = () => ({ from: today, to: today, idLocation: location });
  async function login(correo: string) {
    const res = await api().post('/auth/login').send({ correo, password }).expect(200);
    expect(res.body.data.access_token).toEqual(expect.any(String));
    return res.body.data.access_token as string;
  }
  async function ingredient() {
    const res = await api().post('/ingredients').set(auth()).send({
      name: `${prefix}-insumo-${++sequence}`, unit: 'g', minStock: 5,
    }).expect(201);
    return res.body.data;
  }
  async function adjustment(idIngredient: number, direction: string, quantity: number, reason = 'PURCHASE') {
    return api().post('/inventory/adjustments').set(auth()).send({ idIngredient, direction, quantity, reason });
  }
  async function product(idIngredient?: number) {
    const res = await api().post('/menu/beverages').set(auth()).send({
      name: `${prefix}-bebida-${++sequence}`, idDrinkType: typeId,
      idFlavor: flavorId, basePrice: 50, allowsMilk: false,
      ...(idIngredient ? { recipe: [{ idIngredient, baseQuantity: 2 }], isActive: true } : {}),
    }).expect(201);
    return res.body.data;
  }
  async function order(status = 'PENDING', total = 50, payments: { status: string; amount: number }[] = [], idLocation = location) {
    return db.order.create({ data: {
      idClient: clientId, idLocation, scheduleTime: new Date(), total,
      deliveryMode: 'PICKUP', fulfillmentType: 'IMMEDIATE', status,
      payments: { create: payments.map(p => ({ ...p, method: 'CASH' })) },
      statusHistory: { create: { status, by: prefix } },
    } });
  }

  beforeAll(async () => {
    // Conectar primero: si MySQL está detenido no se crea ningún fixture.
    db = new PrismaService();
    await db.$connect();
    await db.$queryRaw`SELECT 1`;
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(db).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new DominioExceptionFilter());
    app.useGlobalInterceptors(new SobreInterceptor());
    const reflector = app.get(Reflector);
    app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
    await app.init();

    location = (await db.location.create({ data: { name: prefix, address: 'Fixture de integración' } })).id;
    otherLocation = (await db.location.create({ data: { name: `${prefix}-otra`, address: 'Fixture de integración' } })).id;
    clientId = (await db.client.create({ data: { firstName: prefix, lastName: 'Prueba', phoneNumber: prefix } })).id;
    const passwordHash = await bcrypt.hash(password, 4);
    for (const rol of ['admin', 'staff', 'client']) {
      const u = await db.usuario.create({ data: {
        correo: `${prefix}-${rol}@example.test`, passwordHash, rol, name: prefix,
        idLocation: location, ...(rol === 'client' ? { idClient: clientId } : {}),
      } });
      if (rol === 'admin') adminId = u.id;
    }
    typeId = (await db.drinkType.create({ data: { name: prefix } })).id;
    flavorId = (await db.flavor.create({ data: { name: prefix, idDrinkType: typeId } })).id;
    adminToken = await login(`${prefix}-admin@example.test`);
    staffToken = await login(`${prefix}-staff@example.test`);
    clientToken = await login(`${prefix}-client@example.test`);
  });

  afterAll(async () => {
    try {
      if (location) {
        // Solo filas de las sucursales/catálogo exclusivos de esta ejecución.
        await db.$transaction(async tx => {
          const locations = [location, otherLocation].filter(Boolean);
          const ingredients = { name: { startsWith: prefix } };
           const orders = { OR: [{ idLocation: { in: locations } }, { idClient: clientId }] };
           await tx.loyaltyTransaction.deleteMany({ where: { idClient: clientId } });
           await tx.payment.deleteMany({ where: { order: orders } });
          await tx.order.deleteMany({ where: orders });
           await tx.auditLog.deleteMany({ where: { OR: [
             { idLocation: { in: locations } }, { userName: prefix },
           ] } });
          if (typeId) {
            await tx.recipeItem.deleteMany({ where: { recipe: { beverage: { idDrinkType: typeId } } } });
            await tx.recipe.deleteMany({ where: { beverage: { idDrinkType: typeId } } });
            await tx.beverage.deleteMany({ where: { idDrinkType: typeId } });
          }
          await tx.inventoryMovement.deleteMany({ where: { ingredient: ingredients } });
          await tx.ingredientStock.deleteMany({ where: { ingredient: ingredients } });
          await tx.ingredient.deleteMany({ where: ingredients });
          if (typeId) {
            await tx.flavor.deleteMany({ where: { idDrinkType: typeId } });
            await tx.drinkType.deleteMany({ where: { id: typeId } });
          }
          await tx.usuario.deleteMany({ where: { idLocation: { in: locations } } });
          if (clientId) await tx.client.delete({ where: { id: clientId } });
          await tx.location.deleteMany({ where: { id: { in: locations } } });
        }, { timeout: 30000 });
      }
    } finally {
      await app?.close();
      await db?.$disconnect();
    }
  });

  it('HU1: crea, edita, filtra y desactiva un insumo persistido', async () => {
    const i = await ingredient();
    expect(i).toMatchObject({ unit: 'g', stock: 0, minStock: 5, isActive: true, idLocation: location });
    await api().patch(`/ingredients/${i.id}`).set(auth()).send({ minStock: 9 }).expect(200);
    expect(await db.ingredientStock.findUnique({ where: { idIngredient_idLocation: { idIngredient: i.id, idLocation: location } } })).toMatchObject({ minStock: 9 });
    await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    const res = await api().get('/ingredients').set(auth()).query({ q: i.name, status: 'inactive' }).expect(200);
    expect(res.body.data).toEqual([expect.objectContaining({ id: i.id, isActive: false })]);
    expect(await db.ingredient.findUnique({ where: { id: i.id } })).toMatchObject({ isActive: false });
  });

  it('HU1: rechaza duplicados, unidad inválida y edición directa del stock', async () => {
    const i = await ingredient();
    await api().post('/ingredients').set(auth()).send({ name: i.name, unit: 'g', minStock: 0 }).expect(409);
    await api().post('/ingredients').set(auth()).send({ name: prefix, unit: 'litros', minStock: 0 }).expect(400);
    await api().patch(`/ingredients/${i.id}`).set(auth()).send({ stock: 999 }).expect(400);
  });

  it('HU2: aumenta/disminuye stock y conserva saldo y responsable', async () => {
    const i = await ingredient();
    expect((await adjustment(i.id, 'IN', 10.5)).status).toBe(201);
    const res = await adjustment(i.id, 'OUT', 2.25, 'WASTE');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ quantity: -2.25, balanceAfter: 8.25, responsible: `${prefix}-admin@example.test` });
    expect(await db.ingredientStock.findUnique({ where: { idIngredient_idLocation: { idIngredient: i.id, idLocation: location } } })).toMatchObject({ stock: 8.25 });
    const other = await db.ingredientStock.findUnique({ where: { idIngredient_idLocation: { idIngredient: i.id, idLocation: otherLocation } } });
    expect(other?.stock).toBe(0);
  });

  it('HU2: salida excesiva no altera stock ni crea movimientos', async () => {
    const i = await ingredient();
    expect((await adjustment(i.id, 'IN', 3)).status).toBe(201);
    expect((await adjustment(i.id, 'OUT', 4)).status).toBe(409);
    expect(await db.inventoryMovement.count({ where: { idIngredient: i.id } })).toBe(1);
    const res = await api().get('/inventory').set(auth()).query({ q: i.name }).expect(200);
    expect(res.body.data[0]).toMatchObject({ stock: 3, state: 'LOW' });
  });

  it('HU2: rechaza insumos inactivos y cantidades no positivas', async () => {
    const i = await ingredient();
    expect((await adjustment(i.id, 'IN', 0)).status).toBe(400);
    expect((await adjustment(i.id, 'OUT', -1)).status).toBe(400);
    await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    expect((await adjustment(i.id, 'IN', 1)).status).toBe(409);
  });

  it('HU3: crea producto con receta, edita sin cambiar ID y desactiva', async () => {
    const i = await ingredient();
    const p = await product(i.id);
    await api().patch(`/menu/beverages/${p.id}`).set(auth()).send({ description: 'Editado', basePrice: 75 }).expect(200);
    await api().put(`/menu/beverages/${p.id}/recipe`).set(auth()).send({ items: [{ idIngredient: i.id, baseQuantity: 3 }] }).expect(200);
    expect(await db.beverage.findUnique({ where: { id: p.id }, include: { recipe: { include: { items: true } } } })).toMatchObject({ basePrice: 75, description: 'Editado', recipe: { items: [expect.objectContaining({ baseQuantity: 3 })] } });
    await api().patch(`/menu/beverages/${p.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    expect(await db.beverage.findUnique({ where: { id: p.id } })).toMatchObject({ isActive: false });
  });

  it('HU3: no activa productos sin receta ni acepta insumos inexistentes', async () => {
    const p = await product();
    await api().patch(`/menu/beverages/${p.id}/active`).set(auth()).send({ isActive: true }).expect(409);
    await api().put(`/menu/beverages/${p.id}/recipe`).set(auth()).send({ items: [{ idIngredient: 2147483647, baseQuantity: 1 }] }).expect(404);
    expect(await db.recipeItem.count({ where: { recipe: { idBeverage: p.id } } })).toBe(0);
  });

  it('HU3: consulta uso y productos afectados al desactivar insumos', async () => {
    const i = await ingredient();
    const p = await product(i.id);
    const usage = await api().get(`/ingredients/${i.id}/usage`).set(auth()).expect(200);
    expect(usage.body.data.products).toContainEqual(expect.objectContaining({ id: p.id }));
    const res = await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    expect(res.body.data.affectedProducts).toContainEqual(expect.objectContaining({ id: p.id }));
  });

  it('HU4: alta/edición/desactivación de staff e invalidación de sesión', async () => {
    const email = `${prefix}-nuevo@example.test`;
    const body = { name: `${prefix}-nuevo`, email, phone: '6441234567', temporaryPassword: password };
    const created = await api().post('/staff').set(auth()).send(body).expect(201);
    const id = created.body.data.id;
    expect(created.body.data).toMatchObject({ role: 'staff', idLocation: location, mustChangePassword: true });
    const stored = await db.usuario.findUniqueOrThrow({ where: { id } });
    expect(stored.passwordHash).not.toBe(password);
    expect(await bcrypt.compare(password, stored.passwordHash)).toBe(true);
    await api().post('/staff').set(auth()).send(body).expect(409);
    await api().patch(`/staff/${id}`).set(auth()).send({ name: `${prefix}-editado`, phone: '6447654321' }).expect(200);
    const token = await login(email);
    expect((await db.usuario.findUniqueOrThrow({ where: { id } })).lastLoginAt).not.toBeNull();
    await api().patch(`/staff/${id}/active`).set(auth()).send({ isActive: false }).expect(200);
    await api().get('/inventory').auth(token, { type: 'bearer' }).expect(401);
    await api().post('/auth/login').send({ correo: email, password }).expect(401);
    await api().patch(`/staff/${adminId}/active`).set(auth()).send({ isActive: false }).expect(409);
  });

  it('HU5: historial de estados y bitácora muestran movimientos persistidos', async () => {
    const o = await order();
    await api().patch(`/orders/${o.id}/status`).set(auth()).send({ status: 'IN_PROGRESS' }).expect(200);
    const detail = await api().get(`/orders/${o.id}`).set(auth()).expect(200);
    expect(detail.body.data.history).toContainEqual(expect.objectContaining({ status: 'IN_PROGRESS' }));
    const history = await db.orderStatusHistory.findMany({ where: { idOrder: o.id } });
    expect(history.map(h => h.status)).toEqual(['PENDING', 'IN_PROGRESS']);
    const audit = await api().get('/audit-log').set(auth()).query({ module: 'ORDERS', q: `#${o.id}` }).expect(200);
    expect(audit.body.data.items).toContainEqual(expect.objectContaining({ module: 'ORDERS', reference: `#${o.id}` }));
    const list = await api().get('/orders').set(auth()).query({ q: `#${o.id}`, status: 'IN_PROGRESS', pageSize: 1 }).expect(200);
    expect(list.body.data).toMatchObject({ total: 1, items: [expect.objectContaining({ id: o.id })] });
  });

   it('Portal → dashboard → entrega: persiste cada estado y el cliente ve COMPLETED', async () => {
     const i = await ingredient();
     const p = await product(i.id);
     const created = await api().post('/orders').auth(clientToken, { type: 'bearer' }).send({
       idClient: clientId, deliveryMode: 'PICKUP', fulfillmentType: 'IMMEDIATE',
       details: [{ idBeverage: p.id, quantity: 1 }], notes: prefix,
     }).expect(201);
     const id = created.body.data.id;
     // El portal actual no envía sucursal: MySQL asigna la sucursal 1.
     const persisted = await db.order.findUniqueOrThrow({ where: { id } });
     expect(persisted).toMatchObject({ status: 'PENDING', idLocation: 1 });
     const summary = async () => (await api().get('/dashboard/summary').set(auth())
       .query({ idLocation: persisted.idLocation }).expect(200)).body.data;
     expect((await summary()).attention).toContainEqual(expect.objectContaining({
       idOrder: id, action: 'CHARGE',
     }));
     await api().post('/payments').auth(clientToken, { type: 'bearer' }).send({
       idOrder: id, method: 'CASH',
     }).expect(201);
     expect((await summary()).attention).toContainEqual(expect.objectContaining({
       idOrder: id, action: 'ACCEPT',
     }));
     const otherBranch = await api().get('/dashboard/summary').set(auth())
       .query({ idLocation: location }).expect(200);
     expect(otherBranch.body.data.attention).not.toContainEqual(expect.objectContaining({ idOrder: id }));
     for (const status of ['IN_PROGRESS', 'READY']) {
       await api().patch(`/orders/${id}/status`).set(auth()).send({ status }).expect(200);
       expect(await db.order.findUnique({ where: { id } })).toMatchObject({ status });
     }
     await api().post(`/orders/${id}/arrived`).auth(clientToken, { type: 'bearer' }).expect(200);
     expect((await summary()).attention).toContainEqual(expect.objectContaining({
       idOrder: id, action: 'DELIVER',
     }));
     const before = (await summary()).counts.completedToday;
     await api().patch(`/orders/${id}/status`).set(auth()).send({ status: 'COMPLETED' }).expect(200);
     expect(await db.order.findUnique({ where: { id } })).toMatchObject({ status: 'COMPLETED' });
     const tracking = await api().get(`/orders/${id}/status`).auth(clientToken, { type: 'bearer' }).expect(200);
     expect(tracking.body.data.status).toBe('COMPLETED');
     expect((await summary()).counts.completedToday).toBe(before + 1);
     expect((await summary()).attention).not.toContainEqual(expect.objectContaining({ idOrder: id }));
     const history = await db.orderStatusHistory.findMany({ where: { idOrder: id }, orderBy: { id: 'asc' } });
     expect(history.map(h => h.status)).toEqual(['IN_PROGRESS', 'READY', 'COMPLETED']);
     // Reintentar la entrega no debe duplicar historial ni puntos.
     const points = await db.loyaltyTransaction.count({ where: { idOrder: id } });
     await api().patch(`/orders/${id}/status`).set(auth()).send({ status: 'COMPLETED' }).expect(200);
     expect(await db.loyaltyTransaction.count({ where: { idOrder: id } })).toBe(points);
     expect(await db.orderStatusHistory.count({ where: { idOrder: id } })).toBe(history.length);
   });

   it('Entrega sin pago: responde 409 y conserva READY en MySQL', async () => {
     const o = await order('READY');
     await api().patch(`/orders/${o.id}/status`).set(auth())
       .send({ status: 'COMPLETED' }).expect(409);
     expect(await db.order.findUnique({ where: { id: o.id } })).toMatchObject({ status: 'READY' });
     expect(await db.orderStatusHistory.count({ where: { idOrder: o.id, status: 'COMPLETED' } })).toBe(0);
   });

   it('HU6: historial conserva entradas/salidas incluso de insumos inactivos', async () => {
    const i = await ingredient();
    expect((await adjustment(i.id, 'IN', 8)).status).toBe(201);
    expect((await adjustment(i.id, 'OUT', 2, 'WASTE')).status).toBe(201);
    await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    const before = await db.inventoryMovement.findMany({ where: { idIngredient: i.id }, orderBy: { id: 'asc' } });
    const res = await api().get('/inventory/movements').set(auth()).query({ idIngredient: i.id }).expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ quantity: 8, balanceAfter: 8 }), expect.objectContaining({ quantity: -2, balanceAfter: 6 })]));
    await api().get('/audit-log/export').set(auth()).query({ module: 'INVENTORY' }).expect(200);
    expect(await db.inventoryMovement.findMany({ where: { idIngredient: i.id }, orderBy: { id: 'asc' } })).toEqual(before);
  });

  it('HU7: ventas excluye pagos insuficientes/reembolsos/rechazos y exporta CSV', async () => {
    const before = (await api().get('/reports/sales').set(auth()).query(range()).expect(200)).body.data;
    await order('COMPLETED', 100, [{ status: 'APPROVED', amount: 60 }, { status: 'APPROVED', amount: 60 }]);
    await order('PENDING', 50, [{ status: 'APPROVED', amount: 20 }]);
    await order('CANCELLED', 50, [{ status: 'APPROVED', amount: 50 }]);
    await order('REJECTED', 50, [{ status: 'REFUNDED', amount: 50 }]);
    await order('COMPLETED', 999, [{ status: 'APPROVED', amount: 999 }], otherLocation);
    const report = (await api().get('/reports/sales').set(auth()).query(range()).expect(200)).body.data;
    expect(report.sales - before.sales).toBe(100);
    expect(report.orders - before.orders).toBe(1);
    expect(report.rejectedOrders - before.rejectedOrders).toBe(1);
    const csv = await api().get('/reports/export').set(auth()).query({ ...range(), type: 'sales' }).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('fecha,ventas,ordenes');
    expect(csv.text).toContain(`${today},${report.sales.toFixed(2)},${report.orders}`);
  });

  it('HU8: consumo/merma y CSV incluyen insumos desactivados sin alterar historial', async () => {
    const i = await ingredient();
    await db.inventoryMovement.createMany({ data: [
      { idIngredient: i.id, idLocation: location, movementType: 'SALE', quantity: -1.125, balanceAfter: 5 },
      { idIngredient: i.id, idLocation: location, movementType: 'WASTE', quantity: -0.5, balanceAfter: 4.5 },
      { idIngredient: i.id, idLocation: otherLocation, movementType: 'SALE', quantity: -99, balanceAfter: 0 },
    ] });
    await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    const before = await db.inventoryMovement.findMany({ where: { idIngredient: i.id } });
    const report = (await api().get('/reports/inventory').set(auth()).query(range()).expect(200)).body.data;
    expect(report.consumption).toContainEqual(expect.objectContaining({ idIngredient: i.id, consumed: 1.125 }));
    expect(report.waste).toContainEqual(expect.objectContaining({ idIngredient: i.id, quantity: 0.5 }));
    const csv = await api().get('/reports/export').set(auth()).query({ ...range(), type: 'inventory' }).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(`${i.name},g,no,`);
    expect(csv.text).toContain(',1.125,');
    expect(await db.inventoryMovement.findMany({ where: { idIngredient: i.id } })).toEqual(before);
  });

  it.each(['/reports/sales', '/reports/inventory'])('%s: rechaza rangos inválidos', async path => {
    await api().get(path).set(auth()).query({ from: '2026-12-04', to: '2026-12-01' }).expect(400);
    await api().get(path).set(auth()).query({ from: '2026-02-30', to: '2026-03-01' }).expect(400);
    await api().get(path).set(auth()).query({ from: '2020-01-01', to: '2026-12-01' }).expect(400);
  });

  it('Dashboard real: ruta registrada, cifras persistidas y ventas reservadas al admin', async () => {
    await api().get('/dashboard/summary').expect(401);
    await api().get('/dashboard/summary').auth(clientToken, { type: 'bearer' }).expect(403);
    const resumen = (await api().get('/dashboard/summary').set(auth()).expect(200)).body.data;
    const ventas = (await api().get('/reports/sales').set(auth()).query(range()).expect(200)).body.data;
    expect(resumen).toMatchObject({
      idLocation: location, date: today,
      salesToday: { total: ventas.sales, orders: ventas.orders, averageTicket: ventas.averageTicket },
    });
    for (const [estado, campo] of [['PENDING', 'pending'], ['IN_PROGRESS', 'inProgress'], ['READY', 'ready']]) {
      expect(resumen.counts[campo]).toBe(await db.order.count({ where: { idLocation: location, status: estado } }));
    }
    const staff = await api().get('/dashboard/summary').auth(staffToken, { type: 'bearer' }).expect(200);
    expect(staff.body.data.salesToday).toBeNull();
    await api().get('/dashboard/summary').auth(staffToken, { type: 'bearer' }).query({ idLocation: otherLocation }).expect(403);
    await api().get('/dashboard/summary').set(auth()).query({ idLocation: otherLocation }).expect(200);
    await api().get('/dashboard/summary').set(auth()).query({ idLocation: 2147483647 }).expect(404);
  });

  it('Historial real: incluye todo el día de Sonora sin arrastrar los días vecinos', async () => {
    const inicio = inicioDiaNegocio(today).getTime();
    const fin = siguienteDiaNegocio(today).getTime();
    const reference = `${prefix}-limites`;
    await db.auditLog.createMany({ data: [inicio - 1, inicio, fin - 1, fin].map(at => ({
      at: new Date(at), idLocation: location, userName: prefix, userRole: 'admin',
      module: 'INVENTORY', action: reference, reference,
    })) });
    const q = { ...range(), q: reference };
    const listado = (await api().get('/audit-log').set(auth()).query(q).expect(200)).body.data;
    expect(listado.total).toBe(2);
    expect(listado.items.map((m: { at: string }) => m.at).sort()).toEqual([
      new Date(inicio).toISOString(), new Date(fin - 1).toISOString(),
    ]);
    const csv = await api().get('/audit-log/export').set(auth()).query(q).expect(200);
    expect(csv.text).toContain(new Date(fin - 1).toISOString());
    expect(csv.text).not.toContain(new Date(fin).toISOString());
    const nueva = await order();
    const ordenes = await api().get('/orders').set(auth()).query({ date: today, q: `#${nueva.id}` }).expect(200);
    expect(ordenes.body.data.total).toBe(1);
  });

  it('CSV real: ajustes sin ventas, saldo actual, sucursal e insumos inactivos', async () => {
    const i = await ingredient();
    await adjustment(i.id, 'IN', 100.5);
    await adjustment(i.id, 'OUT', 20.25, 'COUNT_CORRECTION');
    await api().patch(`/ingredients/${i.id}/active`).set(auth()).send({ isActive: false }).expect(200);
    const before = await db.inventoryMovement.findMany({ where: { idIngredient: i.id } });
    const csv = await api().get('/reports/export').set(auth()).query({ ...range(), type: 'inventory' }).expect(200);
    expect(csv.text).toContain('existencia_actual,minimo_actual,consumo,merma,entradas,salidas,ajustes');
    expect(csv.text).toContain(`${location},${today},${today},${i.id},${i.name},g,no,80.25,5,0,0,100.5,20.25,2`);
    expect(await db.inventoryMovement.findMany({ where: { idIngredient: i.id } })).toEqual(before);
    const otra = await api().get('/reports/export').set(auth()).query({ ...range(), idLocation: otherLocation, type: 'inventory' }).expect(200);
    expect(otra.text).not.toContain(',80.25,5,0,0,100.5,20.25,2');
  });

  it.each(['/ingredients', '/menu/admin/products', '/staff', '/audit-log', '/audit-log/export', '/reports/sales', '/reports/inventory', '/reports/export?type=sales'])('%s: exige sesión y rol administrador', async path => {
    await api().get(path).expect(401);
    await api().get(path).auth(staffToken, { type: 'bearer' }).expect(403);
    await api().get(path).auth(clientToken, { type: 'bearer' }).expect(403);
  });
});
