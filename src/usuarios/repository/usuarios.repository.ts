import { Injectable } from '@nestjs/common';
import { Prisma, RolUsuario } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const usuarioPublicSelect = {
  id: true,
  usuario: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
  establecimientoId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UsuarioSelect;

@Injectable()
export class UsuariosRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUsuario(usuario: string) {
    return this.prisma.usuario.findUnique({
      where: { usuario },
    });
  }

  findEstablecimientoById(id: string) {
    return this.prisma.establecimiento.findUnique({
      where: { id },
    });
  }

  create(data: {
    usuario: string;
    passwordHash: string;
    nombre: string;
    email?: string | null;
    rol: RolUsuario;
    establecimientoId?: string | null;
    activo?: boolean;
  }) {
    return this.prisma.usuario.create({
      data: {
        usuario: data.usuario,
        passwordHash: data.passwordHash,
        nombre: data.nombre,
        email: data.email ?? null,
        rol: data.rol,
        establecimientoId: data.establecimientoId ?? null,
        activo: data.activo ?? true,
      },
      select: usuarioPublicSelect,
    });
  }
}
