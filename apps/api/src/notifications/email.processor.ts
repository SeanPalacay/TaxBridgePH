import { Processor, WorkerHost, OnWorkerEvent } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Job } from "bullmq";

/**
 * Email Job Data
 */
interface EmailJobData {
  type: string;
  to: string;
  data: Record<string, any>;
}

/**
 * Email Template Renderers
 */
const EMAIL_TEMPLATES: Record<string, (data: any) => { subject: string; html: string }> = {
  deadline_warning: (data) => ({
    subject: `[TaxBridge] ${data.invoiceCount} Invoice(s) Approaching Deadline`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); padding: 30px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">⚠️ Deadline Warning</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0; border-top: none;">
          <p style="font-size: 16px; color: #334155; margin: 0 0 20px;">
            <strong>${data.invoiceCount} invoice(s)</strong> are approaching the 72-hour BIR transmission deadline.
          </p>
          <p style="font-size: 14px; color: #64748b; margin: 0 0 20px;">
            These invoices have been automatically queued for transmission. No action is required, but you may want to review them.
          </p>
          ${data.invoices?.slice(0, 5).map((inv: any) => `
            <div style="background: white; padding: 15px; border-radius: 8px; margin-bottom: 10px; border: 1px solid #e2e8f0;">
              <div style="font-weight: 600; color: #1e293b;">${inv.number}</div>
              <div style="font-size: 12px; color: #64748b;">Issued: ${new Date(inv.issueDate).toLocaleDateString()} • ${inv.hoursOld}h old</div>
            </div>
          `).join('') || ''}
          ${data.invoiceCount > 5 ? `<p style="font-size: 14px; color: #64748b;">...and ${data.invoiceCount - 5} more</p>` : ''}
          <a href="https://taxbridge.ph${data.dashboardUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 20px;">
            View Invoices
          </a>
        </div>
        <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
          <p>TaxBridge PH • BIR EIS Compliance Middleware</p>
        </div>
      </div>
    `,
  }),

  deadline_critical: (data) => ({
    subject: `🚨 [URGENT] ${data.invoiceCount} Invoice(s) Past BIR Deadline!`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%); padding: 30px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">🚨 URGENT: Deadline Exceeded</h1>
        </div>
        <div style="background: #fef2f2; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #fecaca; border-top: none;">
          <p style="font-size: 16px; color: #991b1b; margin: 0 0 20px; font-weight: 600;">
            ${data.invoiceCount} invoice(s) have exceeded the 72-hour BIR transmission deadline!
          </p>
          <p style="font-size: 14px; color: #7f1d1d; margin: 0 0 20px;">
            Immediate action may be required to avoid penalties. These invoices have been prioritized for urgent transmission.
          </p>
          ${data.invoices?.slice(0, 5).map((inv: any) => `
            <div style="background: white; padding: 15px; border-radius: 8px; margin-bottom: 10px; border: 1px solid #fecaca;">
              <div style="font-weight: 600; color: #991b1b;">${inv.number}</div>
              <div style="font-size: 12px; color: #b91c1c;">Issued: ${new Date(inv.issueDate).toLocaleDateString()} • ${inv.hoursOld}h old (OVERDUE)</div>
            </div>
          `).join('') || ''}
          <a href="https://taxbridge.ph${data.dashboardUrl}" style="display: inline-block; background: #dc2626; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 20px;">
            View Overdue Invoices
          </a>
        </div>
        <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
          <p>TaxBridge PH • BIR EIS Compliance Middleware</p>
        </div>
      </div>
    `,
  }),

  transmission_failed: (data) => ({
    subject: `[TaxBridge] Invoice Transmission Failed: ${data.errorCode}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #dc2626 0%, #f97316 100%); padding: 30px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">❌ Transmission Failed</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0; border-top: none;">
          <p style="font-size: 16px; color: #334155; margin: 0 0 20px;">
            Invoice <strong>${data.invoiceNumber}</strong> failed to transmit to BIR.
          </p>
          <div style="background: #fef2f2; padding: 15px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #fecaca;">
            <div style="font-weight: 600; color: #991b1b;">Error Code: ${data.errorCode}</div>
            <div style="font-size: 14px; color: #7f1d1d; margin-top: 5px;">${data.errorMessage}</div>
          </div>
          <a href="https://taxbridge.ph${data.invoiceUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
            View Invoice Details
          </a>
        </div>
      </div>
    `,
  }),

  duplicate_error: (data) => ({
    subject: `[TaxBridge] Duplicate Invoice Detected: ${data.invoiceNumber}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #eab308 100%); padding: 30px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">⚠️ Duplicate Detected</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0; border-top: none;">
          <p style="font-size: 16px; color: #334155; margin: 0 0 20px;">
            Invoice <strong>${data.invoiceNumber}</strong> was rejected by BIR as a duplicate (SYN003).
          </p>
          <p style="font-size: 14px; color: #64748b; margin: 0 0 20px;">
            This invoice may have already been submitted. Please review and acknowledge if this is expected.
          </p>
          <a href="https://taxbridge.ph${data.invoiceUrl}" style="display: inline-block; background: #f59e0b; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
            Review Invoice
          </a>
        </div>
      </div>
    `,
  }),

  key_expiry: (data) => ({
    subject: `[TaxBridge] Signing Key Expiring Soon`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%); padding: 30px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 24px;">🔑 Key Expiry Warning</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0; border-top: none;">
          <p style="font-size: 16px; color: #334155; margin: 0 0 20px;">
            Your signing key <strong>${data.keyId}</strong> will expire in <strong>${data.daysRemaining} days</strong>.
          </p>
          <p style="font-size: 14px; color: #64748b; margin: 0 0 20px;">
            Please upload a new BIR-registered key before expiration to avoid transmission failures.
          </p>
          <a href="https://taxbridge.ph/dashboard/settings/keys" style="display: inline-block; background: #7c3aed; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
            Manage Keys
          </a>
        </div>
      </div>
    `,
  }),
};

/**
 * Email Processor
 * Handles email delivery via BullMQ queue
 */
@Injectable()
@Processor("email-notifications", {
  concurrency: 3,
})
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private configService: ConfigService) {
    super();
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    const { type, to, data } = job.data;

    this.logger.log(`Processing email job ${job.id}: ${type} to ${to}`);

    try {
      // Get template
      const template = EMAIL_TEMPLATES[type];
      if (!template) {
        throw new Error(`Unknown email template: ${type}`);
      }

      const { subject, html } = template(data);

      // In production, integrate with email service (Resend, SendGrid, etc.)
      // For now, we'll simulate sending
      const emailProvider = this.configService.get<string>("EMAIL_PROVIDER", "console");

      if (emailProvider === "console") {
        // Development: Log to console
        this.logger.log(`📧 Email to: ${to}`);
        this.logger.log(`   Subject: ${subject}`);
        this.logger.debug(`   Body: ${html.substring(0, 200)}...`);
      } else if (emailProvider === "resend") {
        // Production: Use Resend API
        await this.sendViaResend(to, subject, html);
      }

      this.logger.log(`Email sent successfully to ${to}`);

    } catch (error) {
      this.logger.error(`Failed to send email to ${to}: ${error.message}`);
      throw error; // Re-throw for BullMQ retry
    }
  }

  /**
   * Send email via Resend API
   */
  private async sendViaResend(to: string, subject: string, html: string) {
    const apiKey = this.configService.get<string>("RESEND_API_KEY");
    const fromEmail = this.configService.get<string>("EMAIL_FROM", "notifications@taxbridge.ph");

    if (!apiKey) {
      throw new Error("RESEND_API_KEY not configured");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject,
        html,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Resend API error: ${error}`);
    }
  }

  @OnWorkerEvent("completed")
  onCompleted(job: Job<EmailJobData>) {
    this.logger.log(`Email job ${job.id} completed: ${job.data.to}`);
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<EmailJobData>, error: Error) {
    this.logger.error(`Email job ${job.id} failed: ${error.message}`);
  }
}

