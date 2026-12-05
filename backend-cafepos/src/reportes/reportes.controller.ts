import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { ReportExportQueryDto, ReportQueryDto } from '../panel/contrato/administracion.dto';
import { ReportesService } from './reportes.service';

@ApiTags('Reportes')
@Roles(Rol.admin)
@Controller('reports')
export class ReportesController {
    constructor(private readonly service: ReportesService) {}

    @Get('sales')
    @ApiOperation({ summary: 'Ventas reales por sucursal y días inclusivos de Sonora UTC-07 (máximo 366 días)' })
    sales(@Query() q: ReportQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.ventas(q, usuario);
    }

    @Get('inventory')
    @ApiOperation({ summary: 'Consumo, merma y ajustes reales por sucursal y días de Sonora (máximo 366 días)' })
    inventory(@Query() q: ReportQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.inventario(q, usuario);
    }

    @Get('export')
    @ApiOperation({ summary: 'CSV de ventas diarias o inventario: consumo, merma, ajustes y existencias actuales' })
    async export(@Query() q: ReportExportQueryDto, @UsuarioActual() usuario: PayloadJwt,
        @Res() res: Response): Promise<void> {
        const csv = q.type === 'inventory'
            ? await this.service.exportarInventario(q, usuario)
            : await this.service.exportarVentas(q, usuario);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="reporte-${q.type}.csv"`);
        res.send(csv);
    }
}
