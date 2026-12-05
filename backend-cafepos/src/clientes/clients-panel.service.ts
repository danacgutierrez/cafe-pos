// GET /clients/search (staff y admin): buscar al cliente para vincularlo a
// una venta en caja. Por id o teléfono exactos, o por parte del nombre,
// teléfono o correo. Máximo 10 resultados.
import { Injectable } from '@nestjs/common';
import { TELEFONO_MOSTRADOR } from '../ordenes/dominio/mostrador';
import { SearchClientsQueryDto } from '../panel/contrato/operacion.dto';
import type { ClientSummary } from '../panel/contrato/respuestas';
import { PrismaService } from '../prisma/prisma.service';

const MAXIMO = 10;

@Injectable()
export class ClientsPanelService {
    constructor(private readonly prisma: PrismaService) {}

    async buscar(q: SearchClientsQueryDto): Promise<ClientSummary[]> {
        const texto = q.q.trim().replace(/^#/, '');
        const numero = /^\d+$/.test(texto) ? Number(texto) : null;

        const filas = await this.prisma.client.findMany({
            where: {
                phoneNumber: { not: TELEFONO_MOSTRADOR },
                OR: [
                    ...(numero !== null && Number.isSafeInteger(numero) ? [{ id: numero }] : []),
                    { phoneNumber: { contains: texto } },
                    { firstName: { contains: texto } },
                    { lastName: { contains: texto } },
                    { usuario: { correo: { contains: texto.toLowerCase() } } },
                ],
            },
            include: {
                usuario: { select: { correo: true } },
                _count: { select: { orders: true } },
            },
            orderBy: { id: 'asc' },
            take: MAXIMO,
        });

        // Coincidencia exacta de id o teléfono primero.
        const exacta = (c: { id: number; phoneNumber: string }) => c.id === numero || c.phoneNumber === texto;
        return filas
            .sort((a, b) => Number(exacta(b)) - Number(exacta(a)))
            .map((c) => ({
                id: c.id,
                name: `${c.firstName} ${c.lastName}`.trim(),
                phone: c.phoneNumber,
                email: c.usuario?.correo ?? null,
                ordersCount: c._count.orders,
                // Monedero = saldo del programa de lealtad (1 punto = $1), igual
                // que el detalle de la orden.
                walletBalance: Math.round(Math.max(0, Number(c.loyaltyBalance)) * 100) / 100,
                verified: c.usuario !== null,
            }));
    }
}
