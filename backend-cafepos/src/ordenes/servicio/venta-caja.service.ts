// Venta en caja desde el panel (staff y admin): HU 06–09 y 27.
//
//   POST /orders/preview   calcula líneas, monedero y total. No guarda nada.
//   POST /orders/in-store  registra la venta pagada en UNA transacción:
//                          orden IN_STORE en IN_PROGRESS + pago aprobado +
//                          descuento de inventario por receta + monedero.
//
// El precio de cada bebida lo calcula MenuService.quote (RN-01, RN-06, RN-07),
// igual que en la app del cliente. La receta por tamaño usa la del tamaño
// elegido o la base como respaldo.
import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PayloadJwt } from '../../auth/dominio/usuario';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { seleccionarLineasPorTamano } from '../../menu/dominio/receta';
import { MenuService } from '../../menu/servicio/menu.service';
import { CreateInStoreSaleDto, PreviewSaleDto } from '../../panel/contrato/operacion.dto';
import type { Customization, OrderLine, SaleCreated, SalePreview } from '../../panel/contrato/respuestas';
import { PrismaService } from '../../prisma/prisma.service';
import { TELEFONO_MOSTRADOR, esClienteMostrador } from '../dominio/mostrador';
import { OrderPanelService } from './order-panel.service';

// Motivo con el que se guarda el canje de monedero. OrderPanelService lo usa
// para mostrar cuánto monedero se aplicó en el detalle.
export const MOTIVO_MONEDERO = 'Monedero aplicado en caja';

interface Consumo {
    idIngredient: number;
    nombre: string;
    cantidad: number;   // en la unidad de la existencia (kg/L ya convertidos)
    existencia: number;
}

interface Calculo {
    resumen: SalePreview;
    consumos: Consumo[];
    idClient: number | null;
    idPrograma: number | null;
}

const redondear = (n: number, decimales = 2) => {
    const f = 10 ** decimales;
    return Math.round(n * f) / f;
};

@Injectable()
export class VentaCajaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly menu: MenuService,
        private readonly panel: OrderPanelService,
        private readonly auditoria: AuditoriaService,
    ) {}

    async preview(dto: PreviewSaleDto, usuario: PayloadJwt): Promise<SalePreview> {
        const idLocation = await this.panel.sucursalDe(usuario);
        return (await this.calcular(dto, idLocation)).resumen;
    }

    async crear(dto: CreateInStoreSaleDto, usuario: PayloadJwt): Promise<SaleCreated> {
        const idLocation = await this.panel.sucursalDe(usuario);
        const { resumen, consumos, idClient, idPrograma } = await this.calcular(dto, idLocation);

        const efectivo = dto.paymentMethod === 'CASH';
        if (efectivo && dto.cashReceived !== undefined && dto.cashReceived < resumen.total) {
            throw new ConflictException('El efectivo recibido no cubre el total.');
        }

        const cuenta = await this.prisma.usuario.findUnique({ where: { id: usuario.sub } });
        const atendio = cuenta?.name?.trim() || usuario.correo;
        const idCliente = idClient ?? (await this.clienteMostrador());

        const idOrden = await this.prisma.$transaction(async (tx) => {
            const orden = await tx.order.create({
                data: {
                    idClient: idCliente,
                    idLocation,
                    origin: 'IN_STORE',
                    status: 'IN_PROGRESS',
                    deliveryMode: 'PICKUP',
                    fulfillmentType: 'IMMEDIATE',
                    scheduleTime: new Date(),
                    total: resumen.total,
                    deliveryFee: 0,
                    notes: dto.notes?.trim() ?? '',
                    deliveryNotes: '',
                    createdBy: atendio,
                    orderDetails: {
                        create: resumen.lines.map((l) => ({
                            idBeverage: l.idBeverage,
                            quantity: l.quantity,
                            price: l.unitPrice,
                            customization: JSON.stringify(l.customization),
                        })),
                    },
                },
            });

            // Entra y pasa directo a preparación: queda el rastro de los dos pasos.
            await tx.orderStatusHistory.createMany({
                data: [
                    { idOrder: orden.id, status: 'PENDING', by: usuario.correo, note: 'Venta en caja' },
                    { idOrder: orden.id, status: 'IN_PROGRESS', by: usuario.correo, note: null },
                ],
            });

            // Tarjeta simulada (decisión del equipo): se aprueba al registrar.
            await tx.payment.create({
                data: {
                    idOrder: orden.id,
                    method: dto.paymentMethod,
                    amount: resumen.total,
                    status: 'APPROVED',
                    providerPaymentId: dto.paymentMethod === 'CARD' ? `DEMO-${orden.id}-${randomUUID().slice(0, 8)}` : null,
                },
            });

            // Descuento de inventario por receta. El updateMany con la condición
            // de existencia evita vender lo que otra caja acaba de gastar.
            for (const c of consumos) {
                const llave = { idIngredient: c.idIngredient, idLocation };
                const hecho = await tx.ingredientStock.updateMany({
                    where: { ...llave, stock: { gte: c.cantidad } },
                    data: { stock: { decrement: c.cantidad } },
                });
                if (hecho.count !== 1) {
                    throw new ConflictException(`No alcanza ${c.nombre} para esta venta.`);
                }
                const stock = await tx.ingredientStock.findUniqueOrThrow({
                    where: { idIngredient_idLocation: llave },
                });
                // Igual que los ajustes: la sucursal 1 también mueve la existencia global.
                if (idLocation === 1) {
                    await tx.ingredient.update({
                        where: { id: c.idIngredient },
                        data: { stock: { decrement: c.cantidad } },
                    });
                }
                await tx.inventoryMovement.create({
                    data: {
                        ...llave,
                        movementType: 'SALE',
                        quantity: -c.cantidad,
                        balanceAfter: stock.stock,
                        reason: 'Venta en caja',
                        note: `Orden #${orden.id}`,
                        responsible: usuario.correo,
                    },
                });
            }

            // Monedero: 1 punto = $1 (como lo muestra el panel). Se descuenta del
            // saldo y queda un movimiento REDEEM ligado a la orden (RN-44).
            if (idClient !== null && idPrograma !== null && resumen.walletApplied > 0) {
                const cliente = await tx.client.update({
                    where: { id: idClient },
                    data: { loyaltyBalance: { decrement: resumen.walletApplied } },
                });
                await tx.loyaltyTransaction.create({
                    data: {
                        idClient,
                        idLoyaltyProgram: idPrograma,
                        idOrder: orden.id,
                        transactionType: 'REDEEM',
                        pointsEarned: -resumen.walletApplied,
                        balanceAfter: cliente.loyaltyBalance,
                        reason: MOTIVO_MONEDERO,
                        responsible: usuario.correo,
                    },
                });
            }

            return orden.id;
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'ORDERS',
            'Venta en sucursal',
            `#${idOrden}`,
            `Total $${resumen.total} · ${dto.paymentMethod}`,
            idLocation,
        );

        return {
            order: await this.panel.detail(idOrden, usuario),
            change: efectivo && dto.cashReceived !== undefined ? redondear(dto.cashReceived - resumen.total) : null,
        };
    }

    /* ---------- cálculo compartido por preview e in-store ---------- */

    private async calcular(dto: PreviewSaleDto, idLocation: number): Promise<Calculo> {
        const opciones = new Map(
            (await this.prisma.menuOption.findMany({ select: { id: true, name: true } })).map((o) => [o.id, o.name]),
        );

        const lines: OrderLine[] = [];
        const warnings: string[] = [];
        const consumos = new Map<number, Consumo>();

        for (const item of dto.items) {
            const customization: Customization = { ...(item.customization ?? {}) };
            // Precio y validación de opciones: misma regla que la app (409 si algo no aplica).
            const cotizacion = await this.menu.quote({ idBeverage: item.idBeverage, customization: item.customization });
            const bebida = await this.prisma.beverage.findUnique({ where: { id: item.idBeverage }, select: { name: true } });
            const nombre = bebida?.name ?? `Bebida ${item.idBeverage}`;

            const receta = seleccionarLineasPorTamano(
                await this.prisma.recipeItem.findMany({
                    where: { recipe: { idBeverage: item.idBeverage } },
                    include: { ingredient: { include: { stocks: { where: { idLocation } } } } },
                    orderBy: { id: 'asc' },
                }),
                customization.sizeId ?? null,
            );
            if (receta.length === 0) {
                throw new ConflictException(`${nombre} no tiene receta: no se puede vender (RN-03).`);
            }

            for (const r of receta) {
                if (!r.ingredient.isActive) {
                    throw new ConflictException(`${nombre} no está disponible: ${r.ingredient.name} está desactivado.`);
                }
                // La receta va en g/ml; la existencia de kg/L se guarda en kg/L.
                const factor = ['kg', 'L'].includes(r.ingredient.unit) ? 1000 : 1;
                const previo = consumos.get(r.idIngredient);
                const cantidad = redondear((Number(r.baseQuantity) * item.quantity) / factor, 3);
                consumos.set(r.idIngredient, {
                    idIngredient: r.idIngredient,
                    nombre: r.ingredient.name,
                    cantidad: redondear((previo?.cantidad ?? 0) + cantidad, 3),
                    existencia: Number(r.ingredient.stocks[0]?.stock ?? 0),
                });
            }

            if (customization.sizeId === undefined) {
                warnings.push(`${nombre}: no se eligió tamaño, se cobra el precio base.`);
            }
            for (const w of cotizacion.warnings) warnings.push(`${nombre}: ${w}`);

            lines.push({
                idBeverage: item.idBeverage,
                name: nombre,
                quantity: item.quantity,
                unitPrice: cotizacion.total,
                lineTotal: redondear(cotizacion.total * item.quantity),
                customization,
                customizationLabel: this.etiqueta(customization, opciones),
                note: customization.note ?? null,
            });
        }

        // Producto agotado en la sucursal: 409 (contrato).
        for (const c of consumos.values()) {
            if (c.existencia < c.cantidad) {
                throw new ConflictException(`No alcanza ${c.nombre} en esta sucursal para esta venta.`);
            }
        }

        const subtotal = redondear(lines.reduce((s, l) => s + l.lineTotal, 0));

        let idClient: number | null = null;
        let walletAvailable = 0;
        if (dto.idClient !== undefined) {
            const cliente = await this.prisma.client.findUnique({ where: { id: dto.idClient } });
            if (!cliente || esClienteMostrador(cliente)) {
                throw new NotFoundException('Cliente no encontrado.');
            }
            idClient = cliente.id;
            walletAvailable = redondear(Math.max(0, Number(cliente.loyaltyBalance)));
        }

        let walletApplied = 0;
        let idPrograma: number | null = null;
        if (dto.useWallet && idClient !== null && walletAvailable > 0) {
            const programa = await this.prisma.loyaltyProgram.findFirst({ where: { isActive: true } });
            if (programa) {
                idPrograma = programa.id;
                walletApplied = redondear(Math.min(walletAvailable, subtotal));
            } else {
                warnings.push('No hay programa de lealtad activo: no se aplicó el monedero.');
            }
        }

        return {
            resumen: {
                lines,
                subtotal,
                walletAvailable,
                walletApplied,
                total: redondear(subtotal - walletApplied),
                warnings,
            },
            consumos: [...consumos.values()],
            idClient,
            idPrograma,
        };
    }

    // "Mediano · Leche de avena · 50% dulzor", igual que el detalle de la orden.
    private etiqueta(c: Customization, opciones: Map<number, string>): string {
        const partes: string[] = [];
        for (const id of [c.sizeId, c.milkId, c.sweetenerId, ...(c.extraIds ?? [])]) {
            if (id !== undefined && opciones.has(id)) partes.push(opciones.get(id)!);
        }
        if (c.sweetness !== undefined) partes.push(`${c.sweetness}% dulzor`);
        return partes.join(' · ');
    }

    private async clienteMostrador(): Promise<number> {
        const cliente = await this.prisma.client.upsert({
            where: { phoneNumber: TELEFONO_MOSTRADOR },
            create: { firstName: 'Venta', lastName: 'en mostrador', phoneNumber: TELEFONO_MOSTRADOR, loyaltyBalance: 0 },
            update: {},
        });
        return cliente.id;
    }
}
