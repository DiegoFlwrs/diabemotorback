import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { CorreoMasivoDto } from '../dto/correo-masivo.dto.js';
import { ListAlertasDto } from '../dto/list-alertas.dto.js';
import { AlertasService } from '../service/alertas.service.js';

@Controller('alertas')
@UseGuards(JwtAuthGuard)
export class AlertasController {
  constructor(private readonly alertasService: AlertasService) {}

  @Get('resumen')
  resumen() {
    return this.alertasService.resumen();
  }

  @Get('panel')
  panel() {
    return this.alertasService.panel();
  }

  @Get()
  list(@Query() query: ListAlertasDto) {
    return this.alertasService.list(query);
  }

  @Post('correo-masivo')
  correoMasivo(@Body() dto: CorreoMasivoDto) {
    return this.alertasService.prepararCorreoMasivo(dto);
  }
}
