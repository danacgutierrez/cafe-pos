import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { confirmarInventario, devolverInventario } from './order-inventory';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderRepository } from '../dominio/order.repository';
import { Order, LoyaltyProgram, OrderStatus, TransactionType } from '../dominio/entidades';
import { Product } from '../../productos/dominio/entidades';
import { Client } from '../../clientes/dominio/entidades';

@Injectable()
export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async save(datos: any): Promise<Order> {
    if (datos.idLocation !== undefined &&
        !(await this.prisma.location.findUnique({ where: { id: datos.idLocation } }))) {
      throw new NotFoundException('Sucursal no encontrada.');
    }

    const orderBd = await this.prisma.order.create({
      data: {
        ...(datos.idLocation !== undefined && { idLocation: datos.idLocation }),
        ...(datos.origin !== undefined && { origin: datos.origin }),
        scheduleTime: datos.scheduleTime,
        notes: datos.notes ?? '',
        total: datos.total,
        deliveryNotes: datos.deliveryNotes ?? '',
        deliveryMode: datos.deliveryMode,
        deliveryFee: datos.deliveryFee,
        fulfillmentType: datos.fulfillmentType,
        idClient: datos.idClient,
        
        orderDetails: {
          create: datos.orderDetails.map((detail: any) => ({
            quantity: detail.quantity,
            price: detail.price,
            idProduct: detail.idProduct ?? null,
            idBeverage: detail.idBeverage ?? null,
            customization: detail.customization ?? null,
          })),
        },

        ...(datos.loyaltyTransactions && datos.loyaltyTransactions.length > 0 && {
          loyaltyTransactions: {
            create: datos.loyaltyTransactions.map((tx: any) => ({
              idClient: tx.idClient,
              idLoyaltyProgram: tx.idLoyaltyProgram,
              transactionType: tx.transactionType,
              pointsEarned: tx.pointsEarned,
              balanceAfter: tx.balanceAfter,
            })),
          }
        }),
      },
      include: {
        orderDetails: true,
        loyaltyTransactions: true,
      },
    });

    return orderBd as unknown as Order;
  }

  async findAll(): Promise<Order[]> {
    const ordersBd = await this.prisma.order.findMany({
      include: {
        orderDetails: true,
        loyaltyTransactions: true,
      },
    });

    return ordersBd as unknown as Order[];
  }

  async findByClient(idClient: number): Promise<Order[]> {
    const ordersBd = await this.prisma.order.findMany({
      where: { idClient },
      include: {
        orderDetails: true,
        loyaltyTransactions: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return ordersBd as unknown as Order[];
  }

  async findProduct(id: number): Promise<Product | null> {
    const productBd = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!productBd) {
      return null;
    }

    return productBd as Product;
  }

  async findLoyaltyProgramActive(): Promise<LoyaltyProgram | null> {
    const programBd = await this.prisma.loyaltyProgram.findFirst({
      where: { isActive: true },
    });

    if (!programBd) {
      return null;
    }

    return programBd as unknown as LoyaltyProgram;
  }

  async findClientById(id: number): Promise<Client | null> {
    const clientBd = await this.prisma.client.findUnique({
      where: { id },
    });

    if (!clientBd) {
      return null;
    }

    return clientBd as unknown as Client;
  }

  async updateClientBalance(idClient: number, newBalance: number): Promise<Client> {
    const clientBd = await this.prisma.client.update({
      where: { id: idClient },
      data: { loyaltyBalance: newBalance },
    });

    return clientBd as unknown as Client;
  }

  async findById(id: number): Promise<Order | null> {
    const orderBd = await this.prisma.order.findUnique({
      where: { id },
      include: {
        orderDetails: true,
        loyaltyTransactions: true,
      },
    });

    if (!orderBd) {
      return null;
    }

    return orderBd as unknown as Order;
  }

  async cancel(id: number): Promise<Order | null> {
    try {
      const orderBd = await this.prisma.$transaction(async (tx) => {
        const vigente = await tx.order.update({ where: { id }, data: { id: { increment: 0 } } });
        if (vigente.status !== OrderStatus.PENDING) {
          throw new ConflictException('Solo se puede cancelar una orden recibida.');
        }
        await devolverInventario(tx, id);
        return tx.order.update({
        where: { id },
        data: {
          status: OrderStatus.CANCELLED,
        },
        include: {
          orderDetails: true,
          loyaltyTransactions: true,
        },
        });
      }, { isolationLevel: 'ReadCommitted' });

      return orderBd as unknown as Order;
    } catch (error) {
      throw error;
    }
  }

  async completeOrderWithPoints(
    idOrder: number,
    idClient: number,
    idLoyaltyProgram: number,
    pointsEarned: number,
    newBalance: number
  ): Promise<Order> {

    const orderBd = await this.prisma.$transaction(async (tx) => {
      const vigente = await confirmarInventario(tx, idOrder);
      if (vigente.status !== OrderStatus.READY) {
        throw new ConflictException('Solo se puede entregar una orden lista.');
      }
      // Cambiar estado de la orden
      const updatedOrder = await tx.order.update({
        where: { id: idOrder },
        data: { status: OrderStatus.COMPLETED },
        include: {
          orderDetails: true,
          loyaltyTransactions: true
        }
      });

      // RN-23/RN-37: si otro flujo ya otorgó los puntos de esta orden no se
      // vuelven a sumar. El estado sí se actualiza porque es idempotente.
      const yaGanoPuntos = await tx.loyaltyTransaction.findFirst({
        where: { idOrder, transactionType: TransactionType.EARN },
      });

      if (yaGanoPuntos) {
        return updatedOrder;
      }

      // Registrar la transacción de puntos
      await tx.loyaltyTransaction.create({
        data: {
          idClient: idClient,
          idOrder: idOrder,
          idLoyaltyProgram: idLoyaltyProgram,
          transactionType: TransactionType.EARN,
          pointsEarned: pointsEarned,
          balanceAfter: newBalance
        }
      });

      // Actualizar el saldo del cliente
      await tx.client.update({
        where: { id: idClient },
        data: { loyaltyBalance: newBalance }
      });

      return updatedOrder;
    }, { isolationLevel: 'ReadCommitted' });

    return orderBd as unknown as Order;
  }

  async completeOrder(id: number): Promise<Order> {
    const orderBd = await this.prisma.$transaction(async (tx) => {
      const vigente = await confirmarInventario(tx, id);
      if (vigente.status !== OrderStatus.READY) {
        throw new ConflictException('Solo se puede entregar una orden lista.');
      }
      return tx.order.update({
      where: { id },
      data: { status: 'COMPLETED' },
      include: { 
        orderDetails: true,
        loyaltyTransactions: true 
      }
      });
    }, { isolationLevel: 'ReadCommitted' });

    return orderBd as unknown as Order;
  }
}
