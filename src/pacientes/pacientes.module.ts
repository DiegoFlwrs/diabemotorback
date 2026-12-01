import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PacientesController } from './controller/pacientes.controller.js';
import { PacientesRepository } from './repository/pacientes.repository.js';
import { PacientesService } from './service/pacientes.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PacientesController],
  providers: [PacientesRepository, PacientesService],
  exports: [PacientesService],
})
export class PacientesModule {}
