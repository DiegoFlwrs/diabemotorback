import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class PacientesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(params: {
    page: number;
    limit: number;
    q?: string;
  }) {
    const where = this.buildSearchWhere(params.q);
    const skip = (params.page - 1) * params.limit;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.paciente.count({ where }),
      this.prisma.paciente.findMany({
        where,
        skip,
        take: params.limit,
        orderBy: [{ apePaterno: 'asc' }, { nombres: 'asc' }],
        include: {
          establecimiento: {
            select: { id: true, nombre: true },
          },
        },
      }),
    ]);

    return { total, data };
  }

  findById(id: string) {
    return this.prisma.paciente.findUnique({
      where: { id },
      include: {
        establecimiento: {
          select: {
            id: true,
            nombre: true,
            red: true,
            utes: true,
            distrito: true,
            provincia: true,
          },
        },
        atenciones: {
          orderBy: { fechaAtencion: 'desc' },
          take: 20,
          select: {
            id: true,
            fechaAtencion: true,
            tipoAtencion: true,
            servicioEspecialidad: true,
            diagnosticoCodigo: true,
            diagnosticoDescripcion: true,
            profesional: true,
            fuente: true,
          },
        },
        seguimientos: {
          orderBy: { fechaControl: 'desc' },
          take: 20,
          select: {
            id: true,
            fechaControl: true,
            glucosaAyunas: true,
            glucosaPost: true,
            hba1c: true,
            peso: true,
            talla: true,
            imc: true,
            presionSistolica: true,
            presionDiastolica: true,
            enMeta: true,
            observaciones: true,
          },
        },
      },
    });
  }

  private buildSearchWhere(q?: string): Prisma.PacienteWhereInput {
    const term = q?.trim();
    if (!term) {
      return {};
    }

    return {
      OR: [
        { numeroDocumento: { contains: term, mode: 'insensitive' } },
        { historiaClinica: { contains: term, mode: 'insensitive' } },
        { nombres: { contains: term, mode: 'insensitive' } },
        { apePaterno: { contains: term, mode: 'insensitive' } },
        { apeMaterno: { contains: term, mode: 'insensitive' } },
      ],
    };
  }
}
