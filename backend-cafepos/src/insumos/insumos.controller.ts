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
    CreateIngredientDto,
    UpdateIngredientDto,
    SetActivePanelDto,
} from '../panel/contrato/administracion.dto';
import { InsumosService } from './insumos.service';

@Roles(Rol.admin)
@Controller('ingredients')
export class InsumosController {
    constructor(private readonly service: InsumosService) {}

    @Get()
    list(
        @Query() q: ActiveQueryDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.list(q, usuario);
    }

    @Post()
    create(
        @Body() dto: CreateIngredientDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.create(dto, usuario);
    }

    @Patch(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateIngredientDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.update(id, dto, usuario);
    }

    @Get(':id/usage')
    usage(@Param('id', ParseIntPipe) id: number) {
        return this.service.usage(id);
    }

    @Patch(':id/active')
    setActive(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SetActivePanelDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.setActive(id, dto.isActive, usuario);
    }
}
