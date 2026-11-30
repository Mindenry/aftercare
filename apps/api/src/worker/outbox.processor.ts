import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, lte } from 'drizzle-orm';
import { outboxEvents, files, serviceReports, workOrders, type Database } from '@aftercare/db';
import PDFDocument from 'pdfkit';
import { DB } from '../common/platform/tokens';
import { StorageService } from '../common/platform/storage.service';
import { DeliveryService } from '../notifications/delivery.service';
import { newId } from '../common/ids';

const BATCH_SIZE = 20;
const MAX_ATTEMPTS = 5;

@Injectable()
export class OutboxProcessor implements OnApplicationShutdown {
  private readonly logger = new Logger(OutboxProcessor.name);
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
    private readonly delivery: DeliveryService,
  ) {}

  /** Processes one batch. Safe to run concurrently: claiming uses a status update. */
  async processBatch(): Promise<{ processed: number; failed: number }> {
    if (this.running) return { processed: 0, failed: 0 };
    this.running = true;
    let processed = 0;
    let failed = 0;
    try {
      const rows = await this.db
        .select()
        .from(outboxEvents)
        .where(and(eq(outboxEvents.status, 'PENDING'), lte(outboxEvents.availableAt, new Date())))
        .orderBy(outboxEvents.createdAt)
        .limit(BATCH_SIZE);

      for (const event of rows) {
        const claimed = await this.db
          .update(outboxEvents)
          .set({ status: 'PENDING', attempts: event.attempts })
          .where(and(eq(outboxEvents.id, event.id), eq(outboxEvents.status, 'PENDING')))
          .then((result) => (result[0]?.affectedRows ?? 0) > 0);
        if (!claimed) continue;

        try {
          await this.handle(event.id, event.eventType, event.payload as Record<string, unknown>, event.organizationId);
          await this.db.update(outboxEvents).set({
            status: 'PROCESSED',
            processedAt: new Date(),
            attempts: event.attempts + 1,
            lastError: null,
          }).where(eq(outboxEvents.id, event.id));
          processed += 1;
        } catch (error) {
          const attempts = event.attempts + 1;
          const message = error instanceof Error ? error.message.slice(0, 1000) : 'unknown error';
          const failedPermanently = attempts >= MAX_ATTEMPTS;
          await this.db.update(outboxEvents).set({
            status: failedPermanently ? 'FAILED' : 'PENDING',
            attempts,
            lastError: message,
            availableAt: new Date(Date.now() + Math.min(2 ** attempts, 60) * 1000),
          }).where(eq(outboxEvents.id, event.id));
          failed += 1;
          this.logger.warn(`Outbox event ${event.id} failed (attempt ${attempts}): ${message}`);
        }
      }
    } finally {
      this.running = false;
    }
    return { processed, failed };
  }

  private async handle(
    eventId: string,
    eventType: string,
    payload: Record<string, unknown>,
    organizationId: string,
  ): Promise<void> {
    if (eventType === 'report.render') {
      await this.renderReport(payload, organizationId);
      return;
    }
    if (eventType === 'email.send') {
      const to = payload.to as string | undefined;
      const subject = payload.subject as string | undefined;
      const body = payload.body as string | undefined;
      if (!to || !subject || !body) throw new Error('email.send payload is incomplete');
      await this.delivery.sendEmail({ to, subject, body });
      return;
    }
    // Everything else is a domain event: fan out to the organization's signed
    // webhook endpoints. No endpoints means nothing to do.
    await this.delivery.deliverWebhooks(organizationId, eventType, payload);
    void eventId;
  }

  private async renderReport(payload: Record<string, unknown>, organizationId: string): Promise<void> {
    const workOrderId = payload.workOrderId as string | undefined;
    const reportId = payload.reportId as string | undefined;
    if (!workOrderId || !reportId) throw new Error('report.render payload is incomplete');

    const [report] = await this.db.select().from(serviceReports).where(eq(serviceReports.id, reportId)).limit(1);
    if (!report) throw new Error('Report not found');
    if (report.pdfFileId) return; // idempotent

    const [workOrder] = await this.db.select().from(workOrders).where(eq(workOrders.id, workOrderId)).limit(1);
    const buffer = await this.buildPdf(report, workOrder?.woNumber ?? workOrderId);
    const fileId = newId();
    const key = `${organizationId}/report-pdf/${fileId}.pdf`;
    await this.storage.uploadObject(key, buffer, 'application/pdf');

    await this.db.transaction(async (tx) => {
      await tx.insert(files).values({
        id: fileId,
        organizationId,
        storageKey: key,
        bucket: this.storage.bucket,
        originalName: `${report.reportNumber}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: buffer.length,
      });
      await tx.update(serviceReports).set({ pdfFileId: fileId }).where(eq(serviceReports.id, reportId));
    });
  }

  private buildPdf(report: typeof serviceReports.$inferSelect, woNumber: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 56, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text('AFTERCARE Service Report', { align: 'left' });
      doc.moveDown(0.5);
      doc.fontSize(10).fillColor('#555555').text(`Report ${report.reportNumber} · Work order ${woNumber}`);
      doc.moveDown(1.2);
      doc.fillColor('#111111').fontSize(12).text('Summary');
      doc.fontSize(10).text(report.summary ?? 'No summary recorded.');
      doc.moveDown(1);
      doc.fontSize(12).text('Work performed');
      doc.fontSize(10).text(report.workSummary ?? 'No work summary recorded.');
      if (report.recommendations) {
        doc.moveDown(1);
        doc.fontSize(12).text('Recommendations');
        doc.fontSize(10).text(report.recommendations);
      }
      doc.moveDown(2);
      doc.fontSize(8).fillColor('#777777').text(`Generated ${new Date().toISOString()}`);
      doc.end();
    });
  }

  onApplicationShutdown(): void {
    this.logger.log('Outbox processor stopped');
  }
}
