import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { EnvioMasivoDto } from '../dto/envio-masivo.dto.js';
import { ListNotificacionesDto } from '../dto/list-notificaciones.dto.js';
import { NotificacionesService } from '../service/notificaciones.service.js';

@Controller('notificaciones')
@UseGuards(JwtAuthGuard)
export class NotificacionesController {
  constructor(
    private readonly notificacionesService: NotificacionesService,
  ) {}

  @Get()
  list(@Query() query: ListNotificacionesDto) {
    return this.notificacionesService.list(query);
  }

  @Post('envio-masivo')
  envioMasivo(@Body() dto: EnvioMasivoDto) {
    return this.notificacionesService.envioMasivo(dto);
  }
}
