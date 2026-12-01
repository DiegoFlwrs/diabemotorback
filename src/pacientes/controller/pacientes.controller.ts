import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { ListPacientesDto } from '../dto/list-pacientes.dto.js';
import { PacientesService } from '../service/pacientes.service.js';

@Controller('pacientes')
@UseGuards(JwtAuthGuard)
export class PacientesController {
  constructor(private readonly pacientesService: PacientesService) {}

  @Get()
  list(@Query() query: ListPacientesDto) {
    return this.pacientesService.list(query);
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.pacientesService.findById(id);
  }
}
