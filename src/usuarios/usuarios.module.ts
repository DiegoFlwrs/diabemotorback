import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsuariosController } from './controller/usuarios.controller.js';
import { UsuariosRepository } from './repository/usuarios.repository.js';
import { UsuariosService } from './service/usuarios.service.js';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [UsuariosController],
  providers: [UsuariosRepository, UsuariosService],
  exports: [UsuariosRepository, UsuariosService],
})
export class UsuariosModule {}
