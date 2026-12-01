import { BadRequestException, Injectable } from '@nestjs/common';
import { MailService } from '../../mail/mail.service.js';
import { SmsService } from '../../sms/sms.service.js';
import { CanalEnvio, EnvioMasivoDto } from '../dto/envio-masivo.dto.js';
import {
  ContactoFiltro,
  ListNotificacionesDto,
} from '../dto/list-notificaciones.dto.js';
import { NotificacionesRepository } from '../repository/notificaciones.repository.js';

const DIAS_VENTANA = 2;

type PacienteNotificacion = Awaited<
  ReturnType<NotificacionesRepository['findByIdsInWindow']>
>[number];

@Injectable()
export class NotificacionesService {
  constructor(
    private readonly notificacionesRepository: NotificacionesRepository,
    private readonly mailService: MailService,
    private readonly smsService: SmsService,
  ) {}

  private ventanaRango() {
    const ahora = new Date();
    const desde = new Date(ahora);
    desde.setHours(0, 0, 0, 0);

    const hasta = new Date(desde);
    hasta.setDate(hasta.getDate() + DIAS_VENTANA);
    hasta.setHours(23, 59, 59, 999);

    return { desde, hasta };
  }

  private nombreCompleto(paciente: PacienteNotificacion): string {
    return [paciente.apePaterno, paciente.apeMaterno, paciente.nombres]
      .filter(Boolean)
      .join(' ');
  }

  private formatFechaHora(value: Date): string {
    return new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'America/Lima',
    }).format(value);
  }

  private buildMapsUrl(paciente: PacienteNotificacion): string {
    const query = [
      paciente.establecimiento?.nombre,
      paciente.establecimiento?.distrito,
      paciente.establecimiento?.provincia ?? 'Trujillo',
      'Perú',
    ]
      .filter(Boolean)
      .join(', ');

    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Trujillo Perú')}`;
  }

  private canalesDisponibles(paciente: PacienteNotificacion) {
    const tieneCorreo = Boolean(paciente.email?.trim());
    const tieneCelular = Boolean(paciente.telefono?.trim());

    return {
      correo: tieneCorreo,
      sms: tieneCelular,
      ambos: tieneCorreo && tieneCelular,
    };
  }

  private mapItem(paciente: PacienteNotificacion) {
    const canales = this.canalesDisponibles(paciente);

    return {
      id: paciente.id,
      nombreCompleto: this.nombreCompleto(paciente),
      numeroDocumento: paciente.numeroDocumento,
      historiaClinica: paciente.historiaClinica,
      email: paciente.email,
      telefono: paciente.telefono,
      proximoControl: paciente.proximoControl,
      establecimiento: paciente.establecimiento,
      mapsUrl: this.buildMapsUrl(paciente),
      canales,
    };
  }

  async list(query: ListNotificacionesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const contacto = query.contacto ?? ContactoFiltro.TODOS;
    const { desde, hasta } = this.ventanaRango();

    const { total, data } = await this.notificacionesRepository.list({
      page,
      limit,
      contacto,
      desde,
      hasta,
    });

    return {
      data: data.map((item) => this.mapItem(item)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        ventanaDias: DIAS_VENTANA,
        desde: desde.toISOString(),
        hasta: hasta.toISOString(),
      },
    };
  }

  private buildSmsBody(paciente: PacienteNotificacion): string {
    const nombre = this.nombreCompleto(paciente);
    const fechaHora = this.formatFechaHora(paciente.proximoControl!);
    const establecimiento =
      paciente.establecimiento?.nombre ?? 'su establecimiento de salud';
    const mapsUrl = this.buildMapsUrl(paciente);

    return `DiabeMonitor: Hola ${nombre}, tiene control DM2 el ${fechaHora} en ${establecimiento}. Ubicación: ${mapsUrl}`;
  }

  async envioMasivo(dto: EnvioMasivoDto) {
    const { desde, hasta } = this.ventanaRango();
    const pacientes = await this.notificacionesRepository.findByIdsInWindow(
      dto.pacienteIds,
      desde,
      hasta,
    );

    if (pacientes.length === 0) {
      throw new BadRequestException(
        'Ningún paciente seleccionado está en la ventana de 2 días con contacto válido.',
      );
    }

    if (dto.canal === CanalEnvio.CORREO || dto.canal === CanalEnvio.AMBOS) {
      this.mailService.assertConfigured();
    }

    if (dto.canal === CanalEnvio.SMS || dto.canal === CanalEnvio.AMBOS) {
      this.smsService.assertConfigured();
    }

    const resultados: Array<{
      pacienteId: string;
      nombreCompleto: string;
      correoEnviado: boolean;
      smsEnviado: boolean;
      errores: string[];
    }> = [];

    let enviadosCorreo = 0;
    let enviadosSms = 0;
    let omitidos = 0;

    for (const paciente of pacientes) {
      const errores: string[] = [];
      let correoEnviado = false;
      let smsEnviado = false;
      const canales = this.canalesDisponibles(paciente);
      const fechaHoraLabel = this.formatFechaHora(paciente.proximoControl!);
      const establecimientoNombre =
        paciente.establecimiento?.nombre ?? 'Establecimiento de salud';
      const mapsUrl = this.buildMapsUrl(paciente);
      const nombre = this.nombreCompleto(paciente);

      const quiereCorreo =
        dto.canal === CanalEnvio.CORREO || dto.canal === CanalEnvio.AMBOS;
      const quiereSms =
        dto.canal === CanalEnvio.SMS || dto.canal === CanalEnvio.AMBOS;

      if (quiereCorreo) {
        if (!canales.correo) {
          errores.push('Sin correo registrado');
        } else {
          try {
            await this.mailService.sendCitaReminderEmail({
              to: paciente.email!.trim(),
              nombre,
              fechaHoraLabel,
              establecimientoNombre,
              mapsUrl,
            });
            correoEnviado = true;
            enviadosCorreo += 1;
          } catch (error) {
            errores.push(
              error instanceof Error
                ? error.message
                : 'Error al enviar correo',
            );
          }
        }
      }

      if (quiereSms) {
        if (!canales.sms) {
          errores.push('Sin celular registrado');
        } else {
          try {
            await this.smsService.sendSms(
              paciente.telefono!.trim(),
              this.buildSmsBody(paciente),
            );
            smsEnviado = true;
            enviadosSms += 1;
          } catch (error) {
            errores.push(
              error instanceof Error ? error.message : 'Error al enviar SMS',
            );
          }
        }
      }

      if (!correoEnviado && !smsEnviado) {
        omitidos += 1;
      }

      resultados.push({
        pacienteId: paciente.id,
        nombreCompleto: nombre,
        correoEnviado,
        smsEnviado,
        errores,
      });
    }

    return {
      canal: dto.canal,
      solicitados: dto.pacienteIds.length,
      procesados: pacientes.length,
      enviadosCorreo,
      enviadosSms,
      omitidos,
      resultados,
    };
  }
}
