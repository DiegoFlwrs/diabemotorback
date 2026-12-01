import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { SmsModule } from '../sms/sms.module.js';
import { NotificacionesController } from './controller/notificaciones.controller.js';
import { NotificacionesRepository } from './repository/notificaciones.repository.js';
import { NotificacionesService } from './service/notificaciones.service.js';

@Module({
  imports: [AuthModule, MailModule, SmsModule],
  controllers: [NotificacionesController],
  providers: [NotificacionesRepository, NotificacionesService],
  exports: [NotificacionesService],
})
export class NotificacionesModule {}
