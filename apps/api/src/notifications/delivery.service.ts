import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { and, eq } from 'drizzle-orm';
import { webhookEndpoints, type Database } from '@aftercare/db';
import { DB } from '../common/platform/tokens';
import { assertWebhookUrl } from './webhook-url';

export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
}

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);
  private transporter?: Transporter;
  private emailsSent = 0;
  private webhooksSent = 0;
  private webhooksFailed = 0;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly config: ConfigService,
  ) {}

  stats() {
    return { emailsSent: this.emailsSent, webhooksSent: this.webhooksSent, webhooksFailed: this.webhooksFailed };
  }

  /** console keeps development offline; smtp uses MAIL_SMTP_URL. */
  private transport(): Transporter {
    if (!this.transporter) {
      const driver = this.config.get<string>('MAIL_DRIVER') ?? 'console';
      if (driver === 'smtp') {
        const url = this.config.get<string>('MAIL_SMTP_URL');
        if (!url) throw new Error('MAIL_SMTP_URL is required when MAIL_DRIVER=smtp');
        this.transporter = nodemailer.createTransport(url);
      } else {
        this.transporter = nodemailer.createTransport({ jsonTransport: true });
      }
    }
    return this.transporter;
  }

  async sendEmail(message: EmailMessage): Promise<void> {
    const from = this.config.get<string>('MAIL_FROM') ?? 'service@aftercare.local';
    const info = await this.transport().sendMail({
      from,
      to: message.to,
      subject: message.subject,
      text: message.body,
    });
    this.emailsSent += 1;
    const driver = this.config.get<string>('MAIL_DRIVER') ?? 'console';
    if (driver === 'console') {
      // No body or recipient is logged: only the transport outcome.
      this.logger.log(`Email queued in console transport (${message.subject.length} char subject)`);
    } else {
      this.logger.log(`Email sent via smtp (${(info as { messageId?: string }).messageId ?? 'no id'})`);
    }
  }

  /**
   * Signs the raw body with HMAC-SHA256 using the endpoint secret. Retries are
   * driven by the outbox attempts counter, not an inner loop, so a failure here
   * leaves the event PENDING for the next batch.
   */
  async deliverWebhooks(organizationId: string, event: string, data: unknown): Promise<number> {
    const endpoints = await this.db.select().from(webhookEndpoints)
      .where(and(eq(webhookEndpoints.organizationId, organizationId), eq(webhookEndpoints.isActive, true)));
    let delivered = 0;
    for (const endpoint of endpoints) {
      const events = Array.isArray(endpoint.events) ? endpoint.events as string[] : [];
      if (events.length > 0 && !events.includes(event) && !events.includes('*')) continue;
      await assertWebhookUrl(endpoint.url, {
        production: this.config.get<string>('NODE_ENV') === 'production',
        allowLoopback: this.config.get<string>('NODE_ENV') !== 'production',
      });
      const body = JSON.stringify({ event, data, at: new Date().toISOString() });
      const timestamp = String(Date.now());
      const signature = createHmac('sha256', endpoint.secret).update(`${timestamp}.${body}`).digest('hex');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-aftercare-event': event,
            'x-aftercare-timestamp': timestamp,
            'x-aftercare-signature': `sha256=${signature}`,
          },
          body,
          signal: controller.signal,
          redirect: 'error',
        });
        if (!response.ok) throw new Error(`webhook returned ${response.status}`);
        delivered += 1;
        this.webhooksSent += 1;
      } catch (error) {
        this.webhooksFailed += 1;
        throw error instanceof Error ? error : new Error('webhook delivery failed');
      } finally {
        clearTimeout(timer);
      }
    }
    return delivered;
  }

  newSecret(): string {
    return randomBytes(32).toString('hex');
  }
}
