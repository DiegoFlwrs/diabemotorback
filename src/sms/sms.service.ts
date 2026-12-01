import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import twilio from 'twilio';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private client: ReturnType<typeof twilio> | null = null;

  assertConfigured(): void {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const from = process.env.TWILIO_FROM?.trim();

    if (
      !sid ||
      !token ||
      !from ||
      sid.includes('ACxxxx') ||
      token.includes('tu_auth_token')
    ) {
      throw new ServiceUnavailableException(
        'SMS no configurado. Define TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN y TWILIO_FROM en el .env.',
      );
    }
  }

  private getClient() {
    this.assertConfigured();

    if (!this.client) {
      this.client = twilio(
        process.env.TWILIO_ACCOUNT_SID!.trim(),
        process.env.TWILIO_AUTH_TOKEN!.trim(),
      );
    }

    return this.client;
  }

  normalizePeruPhone(raw: string): string | null {
    const digits = raw.replace(/\D/g, '');

    if (digits.length === 9 && digits.startsWith('9')) {
      return `+51${digits}`;
    }

    if (digits.length === 11 && digits.startsWith('51')) {
      return `+${digits}`;
    }

    if (digits.length === 12 && digits.startsWith('51')) {
      return `+${digits}`;
    }

    if (raw.trim().startsWith('+') && digits.length >= 11) {
      return `+${digits}`;
    }

    return null;
  }

  async sendSms(toRaw: string, body: string): Promise<void> {
    const to = this.normalizePeruPhone(toRaw);

    if (!to) {
      throw new ServiceUnavailableException(
        `Teléfono inválido para SMS: ${toRaw}`,
      );
    }

    const client = this.getClient();
    const from = process.env.TWILIO_FROM!.trim();

    try {
      await client.messages.create({ from, to, body });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar SMS a ${to}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'No se pudo enviar el SMS. Revisa Twilio (trial, número verificado y TWILIO_FROM).',
      );
    }
  }
}
