import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { MailService } from '../../mail/mail.service.js';
import { CreateUsuarioDto } from '../dto/create-usuario.dto.js';
import { UsuariosRepository } from '../repository/usuarios.repository.js';

const BCRYPT_ROUNDS = 10;

@Injectable()
export class UsuariosService {
  private readonly logger = new Logger(UsuariosService.name);

  constructor(
    private readonly usuariosRepository: UsuariosRepository,
    private readonly mailService: MailService,
  ) {}

  async create(dto: CreateUsuarioDto) {
    this.mailService.assertConfigured();

    const usuarioNormalizado = dto.usuario.trim().toLowerCase();
    const emailNormalizado = dto.email.trim().toLowerCase();
    const nombre = dto.nombre.trim();
    const passwordPlano = dto.password;

    const existente =
      await this.usuariosRepository.findByUsuario(usuarioNormalizado);

    if (existente) {
      throw new ConflictException('El usuario ya existe');
    }

    if (dto.establecimientoId) {
      const establecimiento =
        await this.usuariosRepository.findEstablecimientoById(
          dto.establecimientoId,
        );

      if (!establecimiento) {
        throw new NotFoundException('El establecimiento no existe');
      }
    }

    const passwordHash = await bcrypt.hash(passwordPlano, BCRYPT_ROUNDS);

    const creado = await this.usuariosRepository.create({
      usuario: usuarioNormalizado,
      passwordHash,
      nombre,
      email: emailNormalizado,
      rol: dto.rol,
      establecimientoId: dto.establecimientoId ?? null,
      activo: dto.activo ?? true,
    });

    try {
      await this.mailService.sendWelcomeEmail({
        to: emailNormalizado,
        nombre,
        usuario: usuarioNormalizado,
        password: passwordPlano,
        rol: dto.rol,
      });

      return {
        ...creado,
        correoEnviado: true,
      };
    } catch (error) {
      this.logger.error(
        `Usuario ${creado.usuario} creado, pero falló el correo de bienvenida`,
        error instanceof Error ? error.stack : undefined,
      );

      return {
        ...creado,
        correoEnviado: false,
        correoError:
          'El usuario se creó, pero no se pudo enviar el correo de bienvenida. Revisa MAIL_USER y MAIL_PASS.',
      };
    }
  }
}
