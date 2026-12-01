import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { GenerateReporteDto } from '../dto/generate-reporte.dto.js';
import { ReportesService } from '../service/reportes.service.js';

@Controller('reportes')
@UseGuards(JwtAuthGuard)
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  @Get('filtros')
  filtros() {
    return this.reportesService.getFiltros();
  }

  @Post('epidemiologico')
  generar(@Body() dto: GenerateReporteDto) {
    return this.reportesService.generar(dto);
  }
}
