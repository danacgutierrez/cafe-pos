import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { InsumosController } from './insumos.controller';
import { InsumosService } from './insumos.service';

@Module({
    imports: [PrismaModule],
    controllers: [InsumosController],
    providers: [InsumosService],
    exports: [InsumosService],
})
export class InsumosModule {}
