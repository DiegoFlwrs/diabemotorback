import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByUsuario(usuario: string) {
    return this.prisma.usuario.findFirst({
      where: {
        usuario,
        activo: true,
      },
      select: {
        id: true,
        usuario: true,
        nombre: true,
        email: true,
        rol: true,
        activo: true,
        passwordHash: true,
        establecimientoId: true,
      },
    });
  }
}
