import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { AuditQueryDto } from '../panel/contrato/administracion.dto';
import { AuditoriaService } from './auditoria.service';

@Roles(Rol.admin)
@Controller('audit-log')
export class AuditoriaController {
    constructor(private readonly service: AuditoriaService) {}

    @Get()
    list(@Query() q: AuditQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.list(q, usuario);
    }

    @Get('export')
    async export(
        @Query() q: AuditQueryDto,
        @UsuarioActual() usuario: PayloadJwt,
        @Res() res: Response,
    ): Promise<void> {
        const contenido = await this.service.exportarCsv(q, usuario);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="historial.csv"');
        res.send(contenido);
    }
}
