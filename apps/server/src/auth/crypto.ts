import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const encoder = new TextEncoder();

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Buffer.from(digest).toString('hex');
}

export function timingSafeEqualHex(left: string, right: string): boolean {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function pepper(): string {
  return (
    process.env.AUTH_PEPPER ||
    process.env.MANUS_JWT_SECRET ||
    'local-dev-looma-secret-change-in-prod'
  );
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function randomDigits(length: number): string {
  let value = '';
  while (value.length < length) {
    value += crypto.randomBytes(1)[0]!.toString().padStart(3, '0');
  }
  return value.slice(0, length);
}

const captchaAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCaptcha(length = 4): string {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (byte) => captchaAlphabet[byte % captchaAlphabet.length]).join(
    '',
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  const [scheme, salt, expected] = passwordHash.split('$');
  if (scheme !== 'scrypt' || !salt || !expected) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const actual = derived.toString('hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

export function passwordIsValid(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function captchaImage(answer: string): string {
  const glyphs = answer
    .split('')
    .map((char, index) => {
      const x = 16 + index * 26;
      const y = 28 + (index % 2 === 0 ? -2 : 3);
      const rotate = (index - 1.5) * 8;
      return `<text x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})" font-size="22" font-family="ui-monospace, monospace" fill="#1F2937">${char}</text>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="44" viewBox="0 0 128 44"><rect width="128" height="44" rx="8" fill="#EFF6FF"/><path d="M4 30 C 30 10, 70 40, 124 12" stroke="#93C5FD" fill="none"/>${glyphs}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export function normalizeEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new AuthError(400, 'VALIDATION_ERROR', '请输入有效邮箱');
  }
  return value;
}

export class AuthError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
