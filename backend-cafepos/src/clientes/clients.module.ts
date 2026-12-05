import { Module } from '@nestjs/common';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';
import { ClientsPanelService } from './clients-panel.service';
import { CLIENT_REPOSITORY } from './clients.tokens';
import { PrismaClientRepository } from './infra/client-prisma.repository';

@Module({
  controllers: [ClientsController],
  providers: [
    ClientsService,
    ClientsPanelService,
    {
      provide: CLIENT_REPOSITORY,
      useClass: PrismaClientRepository,
    },
  ],
  exports: [CLIENT_REPOSITORY],
})
export class ClientsModule {}
