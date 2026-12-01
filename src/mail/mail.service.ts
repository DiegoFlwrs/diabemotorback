import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import type { RolUsuario } from '../../generated/prisma/client.js';

type WelcomeEmailParams = {
  to: string;
  nombre: string;
  usuario: string;
  password: string;
  rol: RolUsuario;
};

type CitaReminderEmailParams = {
  to: string;
  nombre: string;
  fechaHoraLabel: string;
  establecimientoNombre: string;
  mapsUrl: string;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  assertConfigured(): void {
    const user = process.env.MAIL_USER?.trim();
    const pass = process.env.MAIL_PASS?.trim();

    if (!user || !pass || user.includes('tu-correo@gmail.com')) {
      throw new ServiceUnavailableException(
        'El envío de correo no está configurado. Define MAIL_USER y MAIL_PASS en el .env (contraseña de aplicación de Gmail).',
      );
    }
  }

  private getTransporter(): Transporter {
    this.assertConfigured();

    if (this.transporter) {
      return this.transporter;
    }

    const user = process.env.MAIL_USER!.trim();
    const pass = process.env.MAIL_PASS!.trim();

    this.transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST?.trim() || 'smtp.gmail.com',
      port: Number(process.env.MAIL_PORT ?? 587),
      secure: false,
      auth: { user, pass },
    });

    return this.transporter;
  }

  private resolveFrom(): string {
    const from = process.env.MAIL_FROM?.trim();
    if (from) {
      return from;
    }

    const user = process.env.MAIL_USER?.trim();
    return user ? `DiabeMonitor <${user}>` : 'DiabeMonitor';
  }

  private rolLabel(rol: RolUsuario): string {
    return rol === 'ADMIN' ? 'Administrador' : 'Médico';
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  private buildWelcomeHtml(params: {
    nombre: string;
    usuario: string;
    password: string;
    rol: string;
    frontendUrl: string;
  }): string {
    const nombre = this.escapeHtml(params.nombre);
    const usuario = this.escapeHtml(params.usuario);
    const password = this.escapeHtml(params.password);
    const rol = this.escapeHtml(params.rol);
    const frontendUrl = this.escapeHtml(params.frontendUrl);

    return `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Bienvenida a DiabeMonitor</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f7fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f7fb;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d7e4f2;box-shadow:0 14px 34px rgba(11,61,110,0.08);">
            <tr>
              <td style="background:linear-gradient(135deg,#0b3d6e 0%,#1a6fb5 55%,#14b8c8 100%);padding:28px 28px 24px;">
                <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#d7f3f7;">
                  Red de Salud de Trujillo
                </p>
                <h1 style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:1.25;color:#ffffff;">
                  DiabeMonitor
                </h1>
                <p style="margin:8px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#e4f3ff;">
                  Plataforma de seguimiento DM2
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:28px 28px 8px;font-family:Arial,Helvetica,sans-serif;color:#0f2744;">
                <h2 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#0b3d6e;">
                  Bienvenida a la plataforma
                </h2>
                <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#0f2744;">
                  Hola <strong style="color:#0b3d6e;">${nombre}</strong>,
                </p>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#5a718c;">
                  Ya tienes acceso a <strong style="color:#0b3d6e;">DiabeMonitor</strong>.
                  Usa estas credenciales para ingresar al panel institucional.
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:0 28px 8px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4f3ff;border:1px solid #c5dff5;border-radius:12px;">
                  <tr>
                    <td style="padding:18px 18px 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#1a6fb5;font-weight:700;">
                      Credenciales de acceso
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 18px 16px;font-family:Arial,Helvetica,sans-serif;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td style="padding:8px 0;font-size:14px;color:#5a718c;width:110px;">Usuario</td>
                          <td style="padding:8px 0;font-size:15px;color:#0b3d6e;font-weight:700;">${usuario}</td>
                        </tr>
                        <tr>
                          <td style="padding:8px 0;border-top:1px solid #c5dff5;font-size:14px;color:#5a718c;">Contraseña</td>
                          <td style="padding:8px 0;border-top:1px solid #c5dff5;font-size:15px;color:#0b3d6e;font-weight:700;font-family:Consolas,Monaco,monospace;">${password}</td>
                        </tr>
                        <tr>
                          <td style="padding:8px 0;border-top:1px solid #c5dff5;font-size:14px;color:#5a718c;">Rol</td>
                          <td style="padding:8px 0;border-top:1px solid #c5dff5;font-size:15px;color:#0b3d6e;font-weight:700;">${rol}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td align="center" style="padding:22px 28px 10px;">
                <a href="${frontendUrl}" style="display:inline-block;background:#0b3d6e;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;padding:12px 22px;border-radius:10px;">
                  Ingresar a DiabeMonitor
                </a>
              </td>
            </tr>

            <tr>
              <td style="padding:8px 28px 24px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#5a718c;text-align:center;">
                  Si el botón no funciona, copia este enlace:<br />
                  <a href="${frontendUrl}" style="color:#1a6fb5;word-break:break-all;">${frontendUrl}</a>
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:0 28px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff8e8;border:1px solid #f0dfb0;border-radius:10px;">
                  <tr>
                    <td style="padding:12px 14px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#7a5b16;">
                      Por seguridad, te recomendamos cambiar tu contraseña después del primer acceso.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="background:#0b3d6e;padding:18px 28px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0 0 4px;font-size:13px;color:#ffffff;font-weight:700;">
                  Equipo DiabeMonitor
                </p>
                <p style="margin:0;font-size:12px;color:#b7d4ef;">
                  Red de Salud de Trujillo · Seguimiento DM2
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
    `.trim();
  }

  private buildCitaReminderHtml(params: {
    nombre: string;
    fechaHoraLabel: string;
    establecimientoNombre: string;
    mapsUrl: string;
  }): string {
    const nombre = this.escapeHtml(params.nombre);
    const fechaHoraLabel = this.escapeHtml(params.fechaHoraLabel);
    const establecimientoNombre = this.escapeHtml(
      params.establecimientoNombre,
    );
    const mapsUrl = this.escapeHtml(params.mapsUrl);

    return `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Recordatorio de control DM2</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f7fb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f7fb;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d7e4f2;box-shadow:0 14px 34px rgba(11,61,110,0.08);">
            <tr>
              <td style="background:linear-gradient(135deg,#0b3d6e 0%,#1a6fb5 55%,#14b8c8 100%);padding:28px 28px 24px;">
                <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#d7f3f7;">
                  Red de Salud de Trujillo
                </p>
                <h1 style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:1.25;color:#ffffff;">
                  DiabeMonitor
                </h1>
                <p style="margin:8px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#e4f3ff;">
                  Recordatorio de control DM2
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:28px 28px 8px;font-family:Arial,Helvetica,sans-serif;color:#0f2744;">
                <h2 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#0b3d6e;">
                  Tiene una cita pendiente
                </h2>
                <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#0f2744;">
                  Hola <strong style="color:#0b3d6e;">${nombre}</strong>,
                </p>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#5a718c;">
                  Le recordamos acudir a su control de diabetes tipo 2 en su
                  establecimiento de salud.
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:0 28px 8px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4f3ff;border:1px solid #c5dff5;border-radius:12px;">
                  <tr>
                    <td style="padding:18px;font-family:Arial,Helvetica,sans-serif;">
                      <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#1a6fb5;font-weight:700;">
                        Detalle de la cita
                      </p>
                      <p style="margin:0 0 8px;font-size:15px;color:#0b3d6e;">
                        <strong>Fecha y hora:</strong> ${fechaHoraLabel}
                      </p>
                      <p style="margin:0;font-size:15px;color:#0b3d6e;">
                        <strong>Establecimiento:</strong> ${establecimientoNombre}
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td align="center" style="padding:22px 28px 10px;">
                <a href="${mapsUrl}" style="display:inline-block;background:#0b3d6e;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;padding:12px 22px;border-radius:10px;">
                  Ver ubicación en Google Maps
                </a>
              </td>
            </tr>

            <tr>
              <td style="padding:8px 28px 24px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#5a718c;text-align:center;">
                  Si el botón no funciona, copie este enlace:<br />
                  <a href="${mapsUrl}" style="color:#1a6fb5;word-break:break-all;">${mapsUrl}</a>
                </p>
              </td>
            </tr>

            <tr>
              <td style="background:#0b3d6e;padding:18px 28px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0 0 4px;font-size:13px;color:#ffffff;font-weight:700;">
                  Equipo DiabeMonitor
                </p>
                <p style="margin:0;font-size:12px;color:#b7d4ef;">
                  Red de Salud de Trujillo · Seguimiento DM2
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
    `.trim();
  }

  async sendCitaReminderEmail(params: CitaReminderEmailParams): Promise<void> {
    const transporter = this.getTransporter();
    const subject = 'Recordatorio de control DM2 - Red de Salud de Trujillo';
    const text = [
      `Hola ${params.nombre},`,
      '',
      'Le recordamos que tiene una cita de control DM2 pendiente.',
      `Fecha y hora: ${params.fechaHoraLabel}`,
      `Establecimiento: ${params.establecimientoNombre}`,
      `Ubicación: ${params.mapsUrl}`,
      '',
      'Saludos,',
      'Equipo DiabeMonitor',
    ].join('\n');

    const html = this.buildCitaReminderHtml({
      nombre: params.nombre,
      fechaHoraLabel: params.fechaHoraLabel,
      establecimientoNombre: params.establecimientoNombre,
      mapsUrl: params.mapsUrl,
    });

    try {
      await transporter.sendMail({
        from: this.resolveFrom(),
        to: params.to,
        subject,
        text,
        html,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar recordatorio de cita a ${params.to}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'No se pudo enviar el correo de recordatorio. Revisa MAIL_USER y MAIL_PASS.',
      );
    }
  }

  async sendWelcomeEmail(params: WelcomeEmailParams): Promise<void> {
    const transporter = this.getTransporter();
    const frontendUrl =
      process.env.FRONTEND_URL?.trim() || 'http://localhost:3000';
    const rol = this.rolLabel(params.rol);

    const subject = 'Bienvenida a DiabeMonitor';
    const text = [
      `Hola ${params.nombre},`,
      '',
      'Te damos la bienvenida a DiabeMonitor, la plataforma de seguimiento DM2 de la Red de Salud de Trujillo.',
      '',
      'Tus credenciales de acceso son:',
      `Usuario: ${params.usuario}`,
      `Contraseña: ${params.password}`,
      `Rol: ${rol}`,
      '',
      `Ingresa aquí: ${frontendUrl}`,
      '',
      'Por seguridad, te recomendamos cambiar tu contraseña después del primer acceso.',
      '',
      'Saludos,',
      'Equipo DiabeMonitor',
    ].join('\n');

    const html = this.buildWelcomeHtml({
      nombre: params.nombre,
      usuario: params.usuario,
      password: params.password,
      rol,
      frontendUrl,
    });

    try {
      await transporter.sendMail({
        from: this.resolveFrom(),
        to: params.to,
        subject,
        text,
        html,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar correo de bienvenida a ${params.to}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'No se pudo enviar el correo de bienvenida. Revisa MAIL_USER y MAIL_PASS (contraseña de aplicación de Gmail).',
      );
    }
  }
}
