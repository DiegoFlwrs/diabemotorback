import { BadRequestException, Injectable } from '@nestjs/common';
import { CacheService } from '../../cache/cache.service.js';
import { DataVersionService } from '../../cache/data-version.service.js';
import { CorreoMasivoDto } from '../dto/correo-masivo.dto.js';
import { ListAlertasDto, TipoAlerta } from '../dto/list-alertas.dto.js';
import { AlertasRepository } from '../repository/alertas.repository.js';

const DIAS_SIN_CONTROL = 90;
const DIAS_PROXIMO = 7;
const ALERTAS_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class AlertasService {
  constructor(
    private readonly alertasRepository: AlertasRepository,
    private readonly cache: CacheService,
    private readonly dataVersion: DataVersionService,
  ) {}

  async resumen() {
    const version = await this.dataVersion.getVersion();
    const cacheKey = `alertas:resumen:${version}`;

    return this.cache.getOrSet(cacheKey, ALERTAS_TTL_MS, async () => {
      const counts = await this.alertasRepository.countResumen({
        diasSinControl: DIAS_SIN_CONTROL,
        diasProximo: DIAS_PROXIMO,
      });

      return {
        ...counts,
        total: counts.critico + counts.atrasado + counts.proximo,
        reglas: {
          hba1cCritico: 8,
          glucosaAyunasCritica: 180,
          diasSinControl: DIAS_SIN_CONTROL,
          diasProximoControl: DIAS_PROXIMO,
        },
      };
    });
  }

  async list(dto: ListAlertasDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 5;
    const tipo = dto.tipo ?? TipoAlerta.TODOS;
    const version = await this.dataVersion.getVersion();
    const cacheKey = `alertas:list:${version}:${tipo}:${page}:${limit}`;

    return this.cache.getOrSet(cacheKey, ALERTAS_TTL_MS, async () => {
      const { data, total } = await this.alertasRepository.findAlertas({
        tipo,
        page,
        limit,
        diasSinControl: DIAS_SIN_CONTROL,
        diasProximo: DIAS_PROXIMO,
      });

      return {
        data: data.map((row) => ({
          id: row.id,
          tipoDocumento: row.tipo_documento,
          numeroDocumento: row.numero_documento,
          apePaterno: row.ape_paterno,
          apeMaterno: row.ape_materno,
          nombres: row.nombres,
          nombreCompleto: [row.ape_paterno, row.ape_materno, row.nombres]
            .filter(Boolean)
            .join(' '),
          email: row.email,
          telefono: row.telefono,
          proximoControl: row.proximo_control,
          establecimientoNombre: row.establecimiento_nombre,
          ultimaAtencion: row.ultima_atencion,
          ultimoControl: row.ultimo_control,
          hba1c: row.hba1c,
          glucosaAyunas: row.glucosa_ayunas,
          enMeta: row.en_meta,
          tipoAlerta: row.tipo_alerta,
          motivo: row.motivo,
        })),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          tipo,
        },
      };
    });
  }

  async panel() {
    const version = await this.dataVersion.getVersion();
    const cacheKey = `alertas:panel:${version}`;

    return this.cache.getOrSet(cacheKey, ALERTAS_TTL_MS, async () => {
      const [resumen, porSector, tendenciaMensual, prioritarios] =
        await Promise.all([
          this.resumen(),
          this.alertasRepository.countAlertasPorSector({
            diasSinControl: DIAS_SIN_CONTROL,
            diasProximo: DIAS_PROXIMO,
          }),
          this.alertasRepository.tendenciaMensual(12),
          this.list({ page: 1, limit: 8, tipo: TipoAlerta.TODOS }),
        ]);

      return {
        resumen,
        porSector,
        tendenciaMensual,
        prioritarios: prioritarios.data,
      };
    });
  }

  async prepararCorreoMasivo(dto: CorreoMasivoDto) {
    const destinatarios = await this.alertasRepository.findEmailsByIds(
      dto.pacienteIds,
    );

    if (destinatarios.length === 0) {
      throw new BadRequestException(
        'Ninguno de los pacientes seleccionados tiene correo registrado',
      );
    }

    // Envío SMTP se conectará en una fase posterior.
    return {
      preparado: true,
      destinatarios: destinatarios.length,
      sinCorreo: dto.pacienteIds.length - destinatarios.length,
      asunto:
        dto.asunto?.trim() ||
        'Recordatorio de control - Red de Salud de Trujillo',
      mensaje:
        dto.mensaje?.trim() ||
        'Le recordamos acudir a su control de diabetes tipo 2 en su establecimiento de salud.',
      correos: destinatarios.map((item) => item.email),
      estado: 'PENDIENTE_SMTP',
    };
  }
}
