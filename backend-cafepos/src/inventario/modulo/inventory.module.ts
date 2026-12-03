import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { InsumosModule } from '../../insumos/insumos.module';
import { INVENTORY_REPOSITORY } from '../dominio/inventory.repository';
import { PrismaInventoryRepository } from '../infra/inventory-prisma.repository';
import { InventoryController } from '../controlador/inventory.controller';
import { InventoryService } from '../servicio/inventory.service';
import { InventoryPanelService } from '../servicio/inventory-panel.service';

@Module({
    imports: [PrismaModule, InsumosModule],
    controllers: [InventoryController],
    providers: [
        InventoryService,
        InventoryPanelService,
        { provide: INVENTORY_REPOSITORY, useClass: PrismaInventoryRepository },
    ],
    exports: [InventoryService],
})
export class InventoryModule {}
