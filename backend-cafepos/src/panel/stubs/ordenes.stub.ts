// STUB · Órdenes, venta en caja, búsqueda de clientes y pagos.
import {
    Body,
    ConflictException,
    Controller,
    ForbiddenException,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
} from '@nestjs/common';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import type {
    ClientSummary,
    OrderDetail,
    OrderListItem,
    OrderStatus,
    Pagina,
    PaymentResult,
    SaleCreated,
    SalePreview,
} from '../contrato/respuestas';
import {
    ChangeOrderStatusDto,
    CreateInStoreSaleDto,
    ListOrdersQueryDto,
    PreviewSaleDto,
    RegisterPaymentDto,
    RejectOrderDto,
    SearchClientsQueryDto,
} from '../contrato/operacion.dto';
import { CreatePaymentDto } from '../../pagos/dto/payment.dto';
import type { Payment } from '../../pagos/dominio/entidades';
import { PaymentsService } from '../../pagos/servicio/payments.service';
import { almacen, ETIQUETAS_RECHAZO, paginar, redondear } from './almacen';

/* ======================================================================
 * SOBRESCRIBEN rutas existentes (módulo "antes")
 * ==================================================================== */

@Controller('orders')
export class OrdenesOverrideStubController {
    // Real: OrdersController.findAll → abrir a staff, filtrar por sucursal
    // del token, agregar filtros y paginación, y responder Pagina<OrderListItem>.
    @Roles(Rol.staff, Rol.admin)
    @Get()
    list(@Query() q: ListOrdersQueryDto, @UsuarioActual() usuario: PayloadJwt): Pagina<OrderListItem> {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const texto = q.q?.toLowerCase().replace('#', '');
        const lista = almacen.orders
            .filter((o) => o.idLocation === idLocation)
            .filter((o) => !q.status || o.status === q.status)
            .filter((o) => !q.origin || o.origin === q.origin)
            .filter((o) => !q.deliveryMode || o.deliveryMode === q.deliveryMode)
            .filter((o) => !q.date || o.createdAt.slice(0, 10) === q.date.slice(0, 10))
            .map((o) => almacen.aListado(o))
            .filter((o) => !texto || String(o.id).includes(texto) || (o.clientName ?? '').toLowerCase().includes(texto));
        return paginar(lista, q.page, q.pageSize);
    }

    // Real: StatusService.changeStatus → además guardar order_status_history
    // y audit_log. La respuesta pasa a ser OrderDetail (incluye `label`).
    @Roles(Rol.staff, Rol.admin)
    @Patch(':id/status')
    changeStatus(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: ChangeOrderStatusDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): OrderDetail {
        const o = almacen.orden(id);
        almacen.verificarSucursal(usuario, o);
        const antes = o.status;
        almacen.cambiarEstado(usuario, o, dto.status);
        almacen.registrar(usuario, 'ORDERS', 'Cambió estado', `#${o.id}`, `${antes} → ${dto.status}`, o.idLocation);
        return almacen.aDetalle(o);
    }
}

@Controller('payments')
export class PagosOverrideStubController {
    constructor(private readonly pagosReales: PaymentsService) {}

    // Real: PaymentsService.create ya hace esto con datos reales. La tarjeta
    // queda simulada (referencia DEMO-…) por decisión del equipo.
    // Si el pedido NO es de los datos de ejemplo, se pasa al servicio real
    // para no romper el checkout de la app del cliente.
    @Post()
    async create(@Body() dto: RegisterPaymentDto, @UsuarioActual() usuario: PayloadJwt): Promise<PaymentResult | Payment> {
        if (!almacen.orders.some((x) => x.id === dto.idOrder)) {
            return this.pagosReales.create(dto as unknown as CreatePaymentDto, usuario);
        }
        const o = almacen.orden(dto.idOrder);
        if (usuario.rol === Rol.client && usuario.idClient !== o.idClient) {
            throw new ForbiddenException('Solo puedes pagar tus propios pedidos');
        }
        almacen.verificarSucursal(usuario, o);
        if (o.status === 'CANCELLED' || o.status === 'REJECTED') {
            throw new ConflictException('No se puede cobrar un pedido cancelado o rechazado.');
        }
        if (o.payment?.state === 'PAID') {
            throw new ConflictException('El pedido ya está pagado.');
        }
        const providerPaymentId = dto.method === 'CARD' ? (dto.providerPaymentId ?? `DEMO-${Date.now()}`) : null;
        o.payment = { method: dto.method, state: 'PAID', cardLast4: dto.method === 'CARD' ? '4242' : null, providerPaymentId };
        almacen.registrar(usuario, 'ORDERS', 'Registró pago', `#${o.id}`, `$${o.total} · ${dto.method}`, o.idLocation);
        return {
            id: almacen.nuevoIdPago(),
            idOrder: o.id,
            method: dto.method,
            amount: o.total,
            status: 'APPROVED',
            providerPaymentId,
            createdAt: new Date().toISOString(),
        };
    }
}

/* ======================================================================
 * NUEVAS rutas (módulo "después")
 * ==================================================================== */

@Controller('orders')
export class OrdenesStubController {
    // Va en "después" para que GET /orders/mine (real) se registre antes y
    // no lo atrape este :id.
    @Roles(Rol.staff, Rol.admin)
    @Get(':id')
    detail(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt): OrderDetail {
        const o = almacen.orden(id);
        almacen.verificarSucursal(usuario, o);
        return almacen.aDetalle(o);
    }

    // Real: estado REJECTED + motivo + mensaje; reembolsar el pago, revertir
    // puntos canjeados, notificar al cliente y escribir audit_log.
    @Roles(Rol.staff, Rol.admin)
    @Post(':id/reject')
    @HttpCode(200)
    reject(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: RejectOrderDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): OrderDetail {
        const o = almacen.orden(id);
        almacen.verificarSucursal(usuario, o);
        if (o.status !== 'PENDING') {
            throw new ConflictException('Solo se puede rechazar una orden recibida que no se ha empezado a preparar.');
        }
        almacen.cambiarEstado(usuario, o, 'REJECTED');
        const by = almacen.staffDe(usuario).name;
        o.rejection = { reason: dto.reason, message: dto.message, at: new Date().toISOString(), by };
        if (o.payment?.state === 'PAID') o.payment.state = 'REFUNDED';
        almacen.registrar(usuario, 'ORDERS', 'Orden rechazada', `#${o.id}`, `Motivo: ${ETIQUETAS_RECHAZO[dto.reason]}`, o.idLocation);
        return almacen.aDetalle(o);
    }

    // Real: el cliente dueño del pedido avisa que llegó (HU 16 de cliente).
    @Roles(Rol.client)
    @Post(':id/arrived')
    @HttpCode(200)
    arrived(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt): { id: number; arrivedAt: string } {
        const o = almacen.orden(id);
        if (usuario.idClient !== o.idClient) {
            throw new ForbiddenException('Solo puedes avisar de tus propios pedidos');
        }
        const abiertos: OrderStatus[] = ['PENDING', 'IN_PROGRESS', 'READY'];
        if (!abiertos.includes(o.status)) {
            throw new ConflictException('El pedido ya fue entregado, cancelado o rechazado.');
        }
        o.arrivedAt = new Date().toISOString();
        return { id: o.id, arrivedAt: o.arrivedAt };
    }

    // Real: reutilizar MenuService.quote por línea; no guarda nada.
    @Roles(Rol.staff, Rol.admin)
    @Post('preview')
    @HttpCode(200)
    preview(@Body() dto: PreviewSaleDto, @UsuarioActual() usuario: PayloadJwt): SalePreview {
        return this.calcular(dto, almacen.sucursalDe(usuario));
    }

    // Real: crear orden IN_STORE + pago + descuento de inventario + movimiento
    // de monedero en UNA transacción; status IN_PROGRESS; createdBy = staff.
    @Roles(Rol.staff, Rol.admin)
    @Post('in-store')
    create(@Body() dto: CreateInStoreSaleDto, @UsuarioActual() usuario: PayloadJwt): SaleCreated {
        const idLocation = almacen.sucursalDe(usuario);
        const resumen = this.calcular(dto, idLocation);
        if (dto.paymentMethod === 'CASH' && dto.cashReceived !== undefined && dto.cashReceived < resumen.total) {
            throw new ConflictException('El efectivo recibido no cubre el total.');
        }
        const id = almacen.nuevoIdOrden();
        const ahora = new Date().toISOString();
        const by = almacen.staffDe(usuario).name;
        almacen.descontarReceta(usuario, idLocation, resumen.lines, id);
        if (dto.idClient && resumen.walletApplied > 0) {
            const c = almacen.clients.find((x) => x.id === dto.idClient)!;
            c.walletBalance = redondear(c.walletBalance - resumen.walletApplied);
        }
        if (dto.idClient) {
            const c = almacen.clients.find((x) => x.id === dto.idClient)!;
            c.ordersCount += 1;
        }
        const rec = {
            id,
            idLocation,
            origin: 'IN_STORE' as const,
            deliveryMode: 'PICKUP' as const,
            status: 'IN_PROGRESS' as OrderStatus,
            idClient: dto.idClient ?? null,
            lines: resumen.lines,
            subtotal: resumen.subtotal,
            walletApplied: resumen.walletApplied,
            total: resumen.total,
            payment: {
                method: dto.paymentMethod,
                state: 'PAID' as const,
                cardLast4: dto.paymentMethod === 'CARD' ? '4242' : null,
                providerPaymentId: dto.paymentMethod === 'CARD' ? `DEMO-${id}` : null,
            },
            createdAt: ahora,
            note: dto.notes ?? null,
            arrivedAt: null,
            vehicle: null,
            history: [
                { status: 'PENDING' as OrderStatus, at: ahora, by },
                { status: 'IN_PROGRESS' as OrderStatus, at: ahora, by },
            ],
            rejection: null,
            deliveryNotes: null,
            scheduleTime: null,
            createdBy: by,
        };
        almacen.orders.unshift(rec);
        const cliente = dto.idClient ? almacen.aCliente(dto.idClient)?.name : 'Sin cliente';
        almacen.registrar(usuario, 'ORDERS', 'Venta en sucursal', `#${id}`, `Total $${resumen.total} · ${dto.paymentMethod} · ${cliente}`, idLocation);
        return {
            order: almacen.aDetalle(rec),
            change: dto.paymentMethod === 'CASH' && dto.cashReceived !== undefined ? redondear(dto.cashReceived - resumen.total) : null,
        };
    }

    private calcular(dto: PreviewSaleDto, idLocation: number): SalePreview {
        const lines = dto.items.map((i) => almacen.linea(i.idBeverage, i.quantity, i.customization ?? {}, idLocation));
        const subtotal = redondear(lines.reduce((s, l) => s + l.lineTotal, 0));
        const cliente = dto.idClient ? almacen.aCliente(dto.idClient) : null;
        if (dto.idClient && !cliente) {
            throw new ConflictException('Cliente no encontrado.');
        }
        const walletAvailable = cliente?.walletBalance ?? 0;
        const walletApplied = dto.useWallet ? redondear(Math.min(walletAvailable, subtotal)) : 0;
        const warnings = lines.filter((l) => !l.customization.sizeId).map((l) => `${l.name}: no se eligió tamaño, se cobra el precio base.`);
        return { lines, subtotal, walletAvailable, walletApplied, total: redondear(subtotal - walletApplied), warnings };
    }
}

@Controller('clients')
export class ClientesStubController {
    // Real: buscar por teléfono exacto, correo exacto o id; máximo 10.
    @Roles(Rol.staff, Rol.admin)
    @Get('search')
    search(@Query() q: SearchClientsQueryDto): ClientSummary[] {
        const t = q.q.trim().toLowerCase();
        return almacen.clients
            .filter((c) => String(c.id) === t || c.phone.includes(t) || (c.email ?? '').toLowerCase().includes(t) || c.name.toLowerCase().includes(t))
            .slice(0, 10)
            .map((c) => ({ ...c }));
    }
}
