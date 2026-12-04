import {
    Injectable,
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import {
    ActiveQueryDto,
    CreateIngredientDto,
    UpdateIngredientDto,
} from '../panel/contrato/administracion.dto';
import type {
    IngredientAdmin,
    IngredientUsage,
    IngredientActiveResult,
    IngredientUnit,
} from '../panel/contrato/respuestas';

@Injectable()
export class InsumosService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditoria: AuditoriaService,
    ) {}

    async sucursalDe(usuario: PayloadJwt, solicitada?: number | string) {
        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });

        if (!cuenta || !cuenta.idLocation) {
            throw new ForbiddenException('Usuario sin sucursal asignada.');
        }

        if (solicitada !== undefined &&
            (!Number.isInteger(Number(solicitada)) || Number(solicitada) <= 0)) {
            throw new BadRequestException('Sucursal invalida.');
        }

        if (cuenta.rol !== Rol.admin &&
            solicitada !== undefined &&
            Number(solicitada) !== cuenta.idLocation) {
            throw new ForbiddenException('No puedes operar otra sucursal.');
        }

        const idLocation = cuenta.rol === Rol.admin && solicitada !== undefined
            ? Number(solicitada)
            : cuenta.idLocation;

        const location = await this.prisma.location.findUnique({
            where: { id: idLocation },
        });

        if (!location) {
            throw new NotFoundException('Sucursal no encontrada.');
        }

        return idLocation;
    }

    private nombreValido(name: string) {
        const nombre = name.trim();

        if (!nombre) {
            throw new BadRequestException('El nombre es obligatorio.');
        }

        return nombre;
    }

    private async validarNombre(name: string, excluirId?: number) {
        const existente = await this.prisma.ingredient.findFirst({
            where: {
                name,
                ...(excluirId !== undefined
                    ? { id: { not: excluirId } }
                    : {}),
            },
        });

        if (existente) {
            throw new ConflictException('Ya existe un insumo con ese nombre.');
        }
    }

    private async buscar(id: number) {
        const insumo = await this.prisma.ingredient.findUnique({
            where: { id },
        });

        if (!insumo) {
            throw new NotFoundException('Insumo no encontrado.');
        }

        return insumo;
    }

    private async respuesta(
        id: number,
        idLocation: number,
    ): Promise<IngredientAdmin> {
        const insumo = await this.buscar(id);

        const existencia = await this.prisma.ingredientStock.findUnique({
            where: {
                idIngredient_idLocation: {
                    idIngredient: id,
                    idLocation,
                },
            },
        });

        const usedInRecipes = await this.prisma.beverage.count({
            where: {
                isActive: true,
                recipe: {
                    is: {
                        items: {
                            some: { idIngredient: id },
                        },
                    },
                },
            },
        });

        return {
            id: insumo.id,
            name: insumo.name,
            unit: insumo.unit as IngredientUnit,
            isActive: insumo.isActive,
            idLocation,
            stock: existencia?.stock ?? 0,
            minStock: existencia?.minStock ?? 0,
            usedInRecipes,
        };
    }

    async list(q: ActiveQueryDto, usuario: PayloadJwt) {
        const idLocation = await this.sucursalDe(usuario, q.idLocation);

        const insumos = await this.prisma.ingredient.findMany({
            where: {
                ...(q.status
                    ? { isActive: q.status === 'active' }
                    : {}),
                ...(q.q
                    ? { name: { contains: q.q.trim() } }
                    : {}),
            },
            orderBy: { name: 'asc' },
        });

        return Promise.all(
            insumos.map(i => this.respuesta(i.id, idLocation)),
        );
    }

    async create(dto: CreateIngredientDto, usuario: PayloadJwt) {
        const idLocation = await this.sucursalDe(usuario, dto.idLocation);
        const name = this.nombreValido(dto.name);

        await this.validarNombre(name);

        const insumo = await this.prisma.$transaction(async tx => {
            const locations = await tx.location.findMany();

            const nuevo = await tx.ingredient.create({
                data: {
                    name,
                    unit: dto.unit,
                    isActive: true,
                    stock: 0,
                    minStock: idLocation === 1 ? dto.minStock : 0,
                },
            });

            await tx.ingredientStock.createMany({
                data: locations.map(l => ({
                    idIngredient: nuevo.id,
                    idLocation: l.id,
                    stock: 0,
                    minStock: l.id === idLocation ? dto.minStock : 0,
                })),
            });

            return nuevo;
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Creó insumo',
            insumo.name,
            `Unidad ${insumo.unit} · mínimo ${dto.minStock}`,
            idLocation,
        );

        return this.respuesta(insumo.id, idLocation);
    }

    async update(id: number, dto: UpdateIngredientDto, usuario: PayloadJwt) {
        const insumo = await this.buscar(id);
        const idLocation = await this.sucursalDe(usuario, dto.idLocation);

        const name = dto.name !== undefined
            ? this.nombreValido(dto.name)
            : insumo.name;

        await this.validarNombre(name, id);

        await this.prisma.$transaction(async tx => {
            if (dto.unit && dto.unit !== insumo.unit) {
                const existencias = await tx.ingredientStock.count({
                    where: {
                        idIngredient: id,
                        stock: { not: 0 },
                    },
                });

                const recetas = await tx.recipeItem.count({
                    where: { idIngredient: id },
                });

                const movimientos = await tx.inventoryMovement.count({
                    where: { idIngredient: id },
                });

                if (existencias || recetas || movimientos || insumo.stock !== 0) {
                    throw new ConflictException(
                        'No puedes cambiar la unidad de un insumo con existencias, recetas o movimientos.',
                    );
                }
            }

            await tx.ingredient.update({
                where: { id },
                data: {
                    name,
                    ...(dto.unit !== undefined
                        ? { unit: dto.unit }
                        : {}),
                    ...(dto.minStock !== undefined && idLocation === 1
                        ? { minStock: dto.minStock }
                        : {}),
                },
            });

            if (dto.minStock !== undefined) {
                await tx.ingredientStock.upsert({
                    where: {
                        idIngredient_idLocation: {
                            idIngredient: id,
                            idLocation,
                        },
                    },
                    update: { minStock: dto.minStock },
                    create: {
                        idIngredient: id,
                        idLocation,
                        stock: 0,
                        minStock: dto.minStock,
                    },
                });
            }
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Editó insumo',
            name,
            [
                dto.unit !== undefined ? `unidad ${dto.unit}` : null,
                dto.minStock !== undefined ? `mínimo ${dto.minStock}` : null,
            ].filter(Boolean).join(' · ') || 'Sin cambios de valor',
            idLocation,
        );

        return this.respuesta(id, idLocation);
    }

    async usage(id: number): Promise<IngredientUsage> {
        await this.buscar(id);

        const products = await this.prisma.beverage.findMany({
            where: {
                recipe: {
                    is: {
                        items: {
                            some: { idIngredient: id },
                        },
                    },
                },
            },
            select: {
                id: true,
                name: true,
                isActive: true,
            },
        });

        return { idIngredient: id, products };
    }

    async setActive(
        id: number,
        isActive: boolean,
        usuario: PayloadJwt,
    ): Promise<IngredientActiveResult> {
        const insumo = await this.buscar(id);
        const idLocation = await this.sucursalDe(usuario);

        await this.prisma.ingredient.update({
            where: { id },
            data: { isActive },
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            isActive ? 'Activó insumo' : 'Desactivó insumo',
            insumo.name,
            `Estado → ${isActive ? 'Activo' : 'Inactivo'}`,
            idLocation,
        );

        const usage = await this.usage(id);

        return {
            ingredient: await this.respuesta(id, idLocation),
            affectedProducts: isActive
                ? []
                : usage.products
                    .filter(p => p.isActive)
                    .map(p => ({ id: p.id, name: p.name })),
        };
    }
}
