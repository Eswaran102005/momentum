import nodemailer, { type Transporter } from 'nodemailer';
import type { AppEnv } from '../config/env.js';
import type { AppLogger } from '../config/logger.js';
import { serviceUnavailable } from '../errors/AppError.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface IEmailService {
  isConfigured(): boolean;
  verifyConnection?(): Promise<void>;
  sendEmail(message: OutboundEmail): Promise<void>;
}

interface SmtpErrorLike {
  code?: string;
  responseCode?: number;
  command?: string;
  message?: string;
}

function isPlaceholderCredentials(user: string, pass: string): boolean {
  if (!user || !pass) return true;
  if (user === 'attendance_system@demo.edu' || pass === 'secret_pass') return true;
  return false;
}

function mapSmtpError(err: unknown): { reason: string; userMessage: string } {
  const candidate = (err && typeof err === 'object' ? err : {}) as SmtpErrorLike;
  const code = candidate.code ?? '';
  const responseCode = candidate.responseCode;

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return {
      reason: 'smtp_auth_failed',
      userMessage:
        'SMTP authentication failed. Verify SMTP_USER and SMTP_PASS in apps/backend/.env.',
    };
  }

  if (
    code === 'ECONNECTION' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ESOCKET'
  ) {
    return {
      reason: 'smtp_connection_failed',
      userMessage:
        'Unable to connect to the SMTP email server. Check SMTP_HOST, SMTP_PORT, and SMTP_SECURE.',
    };
  }

  if (responseCode && responseCode >= 500) {
    return {
      reason: 'smtp_rejected',
      userMessage:
        'The SMTP server rejected this verification email. Check SMTP_FROM / EMAIL_FROM and recipient address.',
    };
  }

  return {
    reason: 'smtp_send_failed',
    userMessage: 'Unable to send verification email via SMTP. Please try again shortly.',
  };
}

export class TransactionalEmailService implements IEmailService {
  private readonly enabled: boolean;
  private readonly isDevEtherealFallback: boolean;
  private readonly smtpHost: string;
  private readonly smtpPort: number;
  private readonly smtpSecure: boolean;
  private readonly fromAddress: string;
  private smtpTransport: Transporter | null = null;
  private ephemeralEtherealPromise: Promise<Transporter> | null = null;

  constructor(
    env: Pick<
      AppEnv,
      | 'nodeEnv'
      | 'emailProvider'
      | 'emailFrom'
      | 'smtpHost'
      | 'smtpPort'
      | 'smtpSecure'
      | 'smtpUser'
      | 'smtpPass'
    >,
    private readonly logger: AppLogger,
    transportOverride?: Transporter
  ) {
    this.smtpHost = env.smtpHost;
    this.smtpPort = env.smtpPort;
    this.smtpSecure = env.smtpSecure;

    const hasRealCredentials =
      Boolean(env.smtpHost) && !isPlaceholderCredentials(env.smtpUser, env.smtpPass);
    const isDevEthereal =
      env.nodeEnv === 'development' &&
      env.smtpHost.toLowerCase() === 'smtp.ethereal.email' &&
      !hasRealCredentials;

    this.isDevEtherealFallback = env.emailProvider !== 'disabled' && isDevEthereal;
    this.enabled = env.emailProvider !== 'disabled' && (hasRealCredentials || isDevEthereal);
    this.fromAddress =
      env.emailFrom || (env.smtpUser ? `MOMENTUM <${env.smtpUser}>` : 'MOMENTUM <noreply@momentum.app>');

    if (this.enabled) {
      if (transportOverride) {
        this.smtpTransport = transportOverride;
      } else if (hasRealCredentials) {
        this.smtpTransport = nodemailer.createTransport({
          host: env.smtpHost,
          port: env.smtpPort,
          secure: env.smtpSecure,
          auth: {
            user: env.smtpUser,
            pass: env.smtpPass,
          },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        });
      }
    }
  }

  isConfigured(): boolean {
    return this.enabled && Boolean(this.fromAddress);
  }

  private async resolveTransport(): Promise<Transporter> {
    if (this.smtpTransport) {
      return this.smtpTransport;
    }

    if (!this.isDevEtherealFallback) {
      throw serviceUnavailable(
        'SMTP email delivery is not configured on this server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM.'
      );
    }

    if (!this.ephemeralEtherealPromise) {
      this.ephemeralEtherealPromise = nodemailer.createTestAccount().then((account) => {
        this.logger.info(
          { host: account.smtp.host, port: account.smtp.port, user: account.user },
          'Provisioned temporary Ethereal SMTP test account for development'
        );
        const transporter = nodemailer.createTransport({
          host: account.smtp.host,
          port: account.smtp.port,
          secure: account.smtp.secure,
          auth: {
            user: account.user,
            pass: account.pass,
          },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        });
        this.smtpTransport = transporter;
        return transporter;
      });
    }

    return this.ephemeralEtherealPromise;
  }

  async verifyConnection(): Promise<void> {
    if (!this.isConfigured()) {
      throw serviceUnavailable(
        'SMTP email delivery is not configured on this server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM.'
      );
    }

    try {
      const transport = await this.resolveTransport();
      await transport.verify();
    } catch (err) {
      const mapped = mapSmtpError(err);
      this.logger.error({ reason: mapped.reason }, 'SMTP connection verification failed');
      throw serviceUnavailable(mapped.userMessage);
    }
  }

  async sendEmail(message: OutboundEmail): Promise<void> {
    if (!this.isConfigured()) {
      throw serviceUnavailable(
        'SMTP email delivery is not configured on this server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM.'
      );
    }

    const recipientDomain = message.to.split('@')[1] ?? 'unknown';

    try {
      const transport = await this.resolveTransport();
      const info = await transport.sendMail({
        from: this.fromAddress,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;
      this.logger.info(
        {
          provider: 'smtp',
          host: this.smtpHost,
          recipientDomain,
          messageId: info.messageId,
          ...(previewUrl ? { previewUrl } : {}),
        },
        'Verification email sent via SMTP'
      );
    } catch (err) {
      const mapped = mapSmtpError(err);
      const errCode = (err as SmtpErrorLike | null)?.code;
      this.logger.error(
        { provider: 'smtp', recipientDomain, reason: mapped.reason, code: errCode },
        'SMTP verification email delivery failed'
      );
      throw serviceUnavailable(mapped.userMessage);
    }
  }
}
