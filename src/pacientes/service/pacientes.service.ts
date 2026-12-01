import { Injectable, NotFoundException } from '@nestjs/common';
import { CacheService } from '../../cache/cache.service.js';
import { DataVersionService } from '../../cache/data-version.service.js';
import { ListPacientesDto } from '../dto/list-pacientes.dto.js';
import { PacientesRepository } from '../repository/pacientes.repository.js';

const PACIENTES_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class PacientesService {
  constructor(
    private readonly pacientesRepository: PacientesRepository,
    private readonly cache: CacheService,
    private readonly dataVersion: DataVersionService,
  ) {}

  async list(dto: ListPacientesDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 5;
    const q = dto.q?.trim() ?? '';
    const version = await this.dataVersion.getVersion();
    const cacheKey = `pacientes:list:${version}:${page}:${limit}:${q.toLowerCase()}`;

    return this.cache.getOrSet(cacheKey, PACIENTES_TTL_MS, async () => {
      const { total, data } = await this.pacientesRepository.findPaginated({
        page,
        limit,
        q,
      });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    });
  }

  async findById(id: string) {
    const version = await this.dataVersion.getVersion();
    const cacheKey = `pacientes:detail:${version}:${id}`;

    return this.cache.getOrSet(cacheKey, PACIENTES_TTL_MS, async () => {
      const paciente = await this.pacientesRepository.findById(id);

      if (!paciente) {
        throw new NotFoundException('Paciente no encontrado');
      }

      return paciente;
    });
  }
}
