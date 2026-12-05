import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { REPORTES_REPOSITORY } from './dominio/reportes.repository';
import { ReportesPrismaRepository } from './infra/reportes-prisma.repository';
import { ReportesController } from './reportes.controller';
import { ReportesService } from './reportes.service';

@Module({
    imports: [PrismaModule],
    controllers: [ReportesController],
    providers: [ReportesService, { provide: REPORTES_REPOSITORY, useClass: ReportesPrismaRepository }],
    exports: [ReportesService],
})
export class ReportesModule {}
