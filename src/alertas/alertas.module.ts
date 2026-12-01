import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AlertasController } from './controller/alertas.controller.js';
import { AlertasRepository } from './repository/alertas.repository.js';
import { AlertasService } from './service/alertas.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AlertasController],
  providers: [AlertasRepository, AlertasService],
  exports: [AlertasService],
})
export class AlertasModule {}
