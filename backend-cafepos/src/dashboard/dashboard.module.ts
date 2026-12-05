import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ReportesModule } from '../reportes/reportes.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
    imports: [PrismaModule, ReportesModule],
    controllers: [DashboardController],
    providers: [DashboardService],
})
export class DashboardModule {}
