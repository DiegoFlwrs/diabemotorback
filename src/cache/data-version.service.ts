import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CacheService } from './cache.service.js';

const VERSION_CACHE_KEY = 'data-version:current';
const VERSION_TTL_MS = 15_000;

@Injectable()
export class DataVersionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /**
   * Fingerprint barato de la data clínica + fecha actual.
   * Si no cambió pacientes/seguimientos/atenciones (ni el día),
   * las consultas pesadas pueden reutilizarse desde cache.
   */
  async getVersion(): Promise<string> {
    return this.cache.getOrSet(VERSION_CACHE_KEY, VERSION_TTL_MS, async () => {
      const rows = await this.prisma.$queryRaw<Array<{ version: string }>>`
        SELECT md5(
          CONCAT_WS(
            '|',
            COALESCE((SELECT MAX(updated_at)::text FROM pacientes), '0'),
            COALESCE((SELECT MAX(updated_at)::text FROM seguimientos_dm2), '0'),
            COALESCE((SELECT MAX(created_at)::text FROM atenciones), '0'),
            CURRENT_DATE::text
          )
        ) AS version
      `;

      return rows[0]?.version ?? `fallback-${Date.now()}`;
    });
  }

  bump() {
    this.cache.invalidateByPrefix('data-version:');
    this.cache.invalidateByPrefix('alertas:');
    this.cache.invalidateByPrefix('pacientes:');
  }
}
