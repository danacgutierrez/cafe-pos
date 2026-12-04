import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Put,
    Query,
} from '@nestjs/common';
import { Publico } from '../../auth/decoradores/publico.decorator';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import {
    CreateBeverageDto,
    CreateDrinkTypeDto,
    CreateFlavorDto,
    CreateOptionDto,
    ProductsQueryDto,
    QuoteDto,
    SaveRecipeDto,
    SetActiveDto,
    UpdateBeverageDto,
    UpdatePriceDto,
} from '../dto/menu.dto';
import { MenuService } from '../servicio/menu.service';

import { LocationQueryDto } from '../../panel/contrato/operacion.dto';

@Controller('menu')
export class MenuController {
    constructor(
        private readonly service: MenuService,
        private readonly auditoria: AuditoriaService,
    ) {}

    @Publico()
    @Get()
    listCatalog(@Query() q: LocationQueryDto) {
        return this.service.listCatalog(Number(q.idLocation ?? 1));
    }

    @Publico()
    @Post('quote')
    @HttpCode(200) // es un cálculo, no crea un recurso
    quote(@Body() dto: QuoteDto) {
        return this.service.quote(dto);
    }

    @Roles(Rol.admin)
    @Post('types')
    createType(@Body() dto: CreateDrinkTypeDto) {
        return this.service.createDrinkType(dto);
    }

    @Roles(Rol.admin)
    @Patch('types/:id/active')
    setTypeActive(@Param('id', ParseIntPipe) id: number, @Body() dto: SetActiveDto) {
        return this.service.setTypeActive(id, dto);
    }

    @Roles(Rol.admin)
    @Post('flavors')
    createFlavor(@Body() dto: CreateFlavorDto) {
        return this.service.createFlavor(dto);
    }

    @Roles(Rol.admin)
    @Patch('flavors/:id/active')
    setFlavorActive(@Param('id', ParseIntPipe) id: number, @Body() dto: SetActiveDto) {
        return this.service.setFlavorActive(id, dto);
    }

    @Roles(Rol.admin)
    @Post('options')
    createOption(@Body() dto: CreateOptionDto) {
        return this.service.createOption(dto);
    }

    @Roles(Rol.admin)
    @Patch('options/:id/active')
    setOptionActive(@Param('id', ParseIntPipe) id: number, @Body() dto: SetActiveDto) {
        return this.service.setOptionActive(id, dto);
    }

    // Panel administrativo: todas las bebidas, activas e inactivas.
    @Roles(Rol.admin)
    @Get('admin/products')
    listAdminProducts(@Query() q: ProductsQueryDto) {
        return this.service.listAdminProducts(q);
    }

    // Panel administrativo: insumos para armar la receta.
    @Roles(Rol.admin)
    @Get('admin/ingredients')
    ingredientOptions() {
        return this.service.ingredientOptions();
    }

    @Roles(Rol.admin)
    @Get('beverages/:id')
    productDetail(@Param('id', ParseIntPipe) id: number) {
        return this.service.productDetail(id);
    }

    @Roles(Rol.admin)
    @Post('beverages')
    async createBeverage(
        @Body() dto: CreateBeverageDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        const producto = await this.service.createBeverage(dto);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Creó producto',
            producto.name,
            `Precio $${producto.basePrice} · Receta ${producto.recipe.length} línea(s)`,
        );
        return producto;
    }

    @Roles(Rol.admin)
    @Patch('beverages/:id')
    async updateBeverage(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateBeverageDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        const producto = await this.service.updateBeverage(id, dto);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Editó producto',
            producto.name,
            `#${producto.id}`,
        );
        return producto;
    }

    @Roles(Rol.admin)
    @Patch('beverages/:id/active')
    async setActive(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SetActiveDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        const producto = await this.service.setBeverageActive(id, dto);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            dto.isActive ? 'Activó producto' : 'Desactivó producto',
            producto.name,
            `#${producto.id}`,
        );
        return producto;
    }

    @Roles(Rol.admin)
    @Patch('beverages/:id/price')
    async updatePrice(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdatePriceDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        const producto = await this.service.updateBeveragePrice(id, dto);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Cambió precio',
            producto.name,
            `Precio $${dto.basePrice}`,
        );
        return producto;
    }

    @Roles(Rol.admin)
    @Put('beverages/:idBeverage/recipe')
    async saveRecipe(
        @Param('idBeverage', ParseIntPipe) idBeverage: number,
        @Body() dto: SaveRecipeDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        const producto = await this.service.saveRecipe(idBeverage, dto);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'CATALOG',
            'Actualizó receta',
            producto.name,
            `${dto.items.length} línea(s)`,
        );
        return producto;
    }
}
