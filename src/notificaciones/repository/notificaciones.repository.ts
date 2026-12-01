import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ContactoFiltro } from '../dto/list-notificaciones.dto.js';

const pacienteSelect = {
  id: true,
  nombres: true,
  apePaterno: true,
  apeMaterno: true,
  numeroDocumento: true,
  historiaClinica: true,
  email: true,
  telefono: true,
  proximoControl: true,
  establecimiento: {
    select: {
      id: true,
      nombre: true,
      distrito: true,
      provincia: true,
      utes: true,
    },
  },
} satisfies Prisma.PacienteSelect;

const hasEmail: Prisma.PacienteWhereInput = {
  AND: [{ email: { not: null } }, { email: { not: '' } }],
};

const hasTelefono: Prisma.PacienteWhereInput = {
  AND: [{ telefono: { not: null } }, { telefono: { not: '' } }],
};

@Injectable()
export class NotificacionesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private contactoWhere(contacto: ContactoFiltro): Prisma.PacienteWhereInput {
    switch (contacto) {
      case ContactoFiltro.CORREO:
        return hasEmail;
      case ContactoFiltro.CELULAR:
        return hasTelefono;
      case ContactoFiltro.AMBOS:
        return { AND: [hasEmail, hasTelefono] };
      case ContactoFiltro.TODOS:
      default:
        return { OR: [hasEmail, hasTelefono] };
    }
  }

  private ventanaWhere(desde: Date, hasta: Date): Prisma.PacienteWhereInput {
    return {
      proximoControl: {
        gte: desde,
        lte: hasta,
      },
    };
  }

  async list(params: {
    page: number;
    limit: number;
    contacto: ContactoFiltro;
    desde: Date;
    hasta: Date;
  }) {
    const where: Prisma.PacienteWhereInput = {
      AND: [
        this.ventanaWhere(params.desde, params.hasta),
        this.contactoWhere(params.contacto),
      ],
    };

    const skip = (params.page - 1) * params.limit;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.paciente.count({ where }),
      this.prisma.paciente.findMany({
        where,
        select: pacienteSelect,
        orderBy: { proximoControl: 'asc' },
        skip,
        take: params.limit,
      }),
    ]);

    return { total, data };
  }

  findByIdsInWindow(ids: string[], desde: Date, hasta: Date) {
    return this.prisma.paciente.findMany({
      where: {
        id: { in: ids },
        AND: [
          this.ventanaWhere(desde, hasta),
          this.contactoWhere(ContactoFiltro.TODOS),
        ],
      },
      select: pacienteSelect,
    });
  }
}
