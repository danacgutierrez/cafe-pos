import {
    Body,
    Controller,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
} from '@nestjs/common';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import {
    ActiveQueryDto,
    CreateStaffDto,
    SetActivePanelDto,
    UpdateStaffDto,
} from '../panel/contrato/administracion.dto';
import type { StaffMember } from '../panel/contrato/respuestas';
import { PersonalService } from './personal.service';

@Roles(Rol.admin)
@Controller('staff')
export class PersonalController {
    constructor(private readonly service: PersonalService) {}

    @Get()
    list(
        @Query() q: ActiveQueryDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): Promise<StaffMember[]> {
        return this.service.list(q, usuario);
    }

    @Post()
    create(
        @Body() dto: CreateStaffDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): Promise<StaffMember> {
        return this.service.create(dto, usuario);
    }

    @Get(':id')
    detail(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() usuario: PayloadJwt,
    ): Promise<StaffMember> {
        return this.service.detail(id, usuario);
    }

    @Patch(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateStaffDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): Promise<StaffMember> {
        return this.service.update(id, dto, usuario);
    }

    @Patch(':id/active')
    setActive(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SetActivePanelDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): Promise<StaffMember> {
        return this.service.setActive(id, dto.isActive, usuario);
    }
}
