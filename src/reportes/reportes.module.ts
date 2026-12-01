import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ReportesController } from './controller/reportes.controller.js';
import { ReportesRepository } from './repository/reportes.repository.js';
import { ReportesService } from './service/reportes.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ReportesController],
  providers: [ReportesRepository, ReportesService],
  exports: [ReportesService],
})
export class ReportesModule {}
