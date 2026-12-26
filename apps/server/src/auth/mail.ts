import nodemailer, {
  type Transporter,
  type TransportOptions,
} from 'nodemailer';
import { AuthError } from './crypto.js';
import { outboundProxyUrl } from '../net/outbound-proxy.js';

type MailInput = {
  to: string;
  subject: string;
  text: string;
};

function readEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) return '';
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

function smtpSettings() {
  const host = readEnv('SMTP_HOST');
  const user = readEnv('SMTP_USER');
  const pass = readEnv('SMTP_PASS').replace(/\s+/g, '');
  const from = readEnv('MAIL_FROM');
  const port = Number(readEnv('SMTP_PORT') || '465');
  if (!host || !user || !pass || !from || !Number.isInteger(port)) return null;
  return { host, port, user, pass, from };
}

let transporter: Transporter | null = null;
let transporterKey = '';

function mailer() {
  const settings = smtpSettings();
  if (!settings) return null;
  const proxy = outboundProxyUrl();
  const key = `${settings.host}:${settings.port}:${settings.user}:${proxy}`;
  if (!transporter || transporterKey !== key) {
    transporter = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.port === 465,
      requireTLS: settings.port === 587,
      auth: { user: settings.user, pass: settings.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      ...(proxy ? { proxy } : {}),
    } as TransportOptions);
    transporterKey = key;
    if (proxy) {
      console.info('[mail] smtp proxy enabled');
    }
  }
  return { transporter, from: settings.from };
}

export function smtpConfigured(): boolean {
  return Boolean(smtpSettings());
}

export function isTestEnv(): boolean {
  return process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
}

export function devOtpEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (isTestEnv()) return true;
  if (process.env.LOOMA_DEV_OTP === '1') return true;
  return !smtpConfigured();
}

export async function sendMail(input: MailInput): Promise<void> {
  if (isTestEnv()) {
    throw new AuthError(500, 'MAIL_BLOCKED', '测试环境不发送邮件');
  }
  const ready = mailer();
  if (!ready) {
    throw new AuthError(503, 'MAIL_NOT_CONFIGURED', '邮件服务尚未配置');
  }
  try {
    await ready.transporter.sendMail({
      from: ready.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    });
  } catch (error) {
    console.error('[mail] send failed', error instanceof Error ? error.message : error);
    throw new AuthError(502, 'MAIL_FAILED', '邮件发送失败，请稍后再试');
  }
}
