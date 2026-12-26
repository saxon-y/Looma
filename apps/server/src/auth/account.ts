import crypto from 'node:crypto';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import {
  DEFAULT_LOCALE,
  otpMailText,
  pickColorForKey,
  systemString,
  type Actor,
  type AppLocale,
} from '@looma/shared';
import { getDb } from '../db/index.js';
import {
  captchaChallenges,
  emailOtpGuards,
  emailOtps,
  sessions,
  users,
} from '../db/schema.js';
import {
  AuthError,
  captchaImage,
  hashPassword,
  normalizeEmail,
  passwordIsValid,
  pepper,
  randomCaptcha,
  randomDigits,
  randomToken,
  sha256,
  timingSafeEqualHex,
  verifyPassword,
} from './crypto.js';
import { enqueueMail } from '../queue/index.js';
import {
  deleteSessionCache,
  readSessionCache,
  writeSessionCache,
} from '../redis/session-cache.js';
import { devOtpEnabled, isTestEnv } from './mail.js';
import { outboundFetch } from '../net/outbound-proxy.js';

const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_LOCK_MS = 15 * 60 * 1000;

export const SESSION_TTL_SEC = SESSION_TTL_MS / 1000;

function actorFromUser(row: {
  id: string;
  name: string;
  email: string | null;
  avatarColor: string;
}): Actor {
  return {
    type: 'user',
    id: row.id,
    name: row.name,
    email: row.email,
    color: row.avatarColor,
  };
}

export async function issueCaptcha() {
  const answer = randomCaptcha();
  const id = crypto.randomUUID();
  const db = getDb();
  await db.insert(captchaChallenges).values({
    id,
    answerHash: await sha256(answer.toLowerCase() + pepper()),
    expiresAt: new Date(Date.now() + CAPTCHA_TTL_MS),
  });
  return {
    id,
    image: captchaImage(answer),
    ...(isTestEnv() ? { answer } : {}),
  };
}

async function consumeCaptcha(captchaId: string, captchaCode: string) {
  if (!captchaId || !captchaCode) {
    throw new AuthError(400, 'CAPTCHA_INVALID', '请先完成图片验证码');
  }
  const db = getDb();
  const challenge = await db.query.captchaChallenges.findFirst({
    where: eq(captchaChallenges.id, captchaId),
  });
  const expired =
    !challenge ||
    Boolean(challenge.consumedAt) ||
    challenge.expiresAt.getTime() <= Date.now();
  if (challenge && !challenge.consumedAt) {
    await db
      .update(captchaChallenges)
      .set({ consumedAt: new Date() })
      .where(eq(captchaChallenges.id, captchaId));
  }
  const actual = await sha256(captchaCode.trim().toLowerCase() + pepper());
  if (
    expired ||
    !challenge ||
    !timingSafeEqualHex(actual, challenge.answerHash)
  ) {
    throw new AuthError(400, 'CAPTCHA_INVALID', '图片验证码不正确或已失效');
  }
}

export async function sendEmailCode(input: {
  email: string;
  captchaId: string;
  captchaCode: string;
  locale?: AppLocale;
}) {
  const email = normalizeEmail(input.email);
  await consumeCaptcha(input.captchaId, input.captchaCode);
  const code = randomDigits(6);
  const bypass = devOtpEnabled();
  const db = getDb();
  const guard = await db.query.emailOtpGuards.findFirst({
    where: eq(emailOtpGuards.email, email),
  });
  if (guard?.lockedUntil && guard.lockedUntil.getTime() > Date.now()) {
    throw new AuthError(429, 'OTP_LOCKED', '验证码错误次数过多，请 15 分钟后再试');
  }
  if (guard?.lastSentAt && Date.now() - guard.lastSentAt.getTime() < OTP_COOLDOWN_MS) {
    throw new AuthError(429, 'OTP_COOLDOWN', '同一邮箱 60 秒内不能重复发送验证码');
  }

  if (!bypass) {
    const locale = input.locale ?? DEFAULT_LOCALE;
    await enqueueMail({
      to: email,
      subject: systemString(locale, 'otpSubject'),
      text: otpMailText(locale, code),
    });
  }

  await db.insert(emailOtps).values({
    id: crypto.randomUUID(),
    email,
    codeHash: await sha256(code + pepper()),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  if (guard) {
    await db
      .update(emailOtpGuards)
      .set({ lastSentAt: new Date() })
      .where(eq(emailOtpGuards.email, email));
  } else {
    await db.insert(emailOtpGuards).values({ email, lastSentAt: new Date() });
  }

  return { sent: true, retryAfter: 60, ...(bypass ? { devCode: code } : {}) };
}

async function consumeEmailCode(email: string, code: string) {
  const db = getDb();
  const guard = await db.query.emailOtpGuards.findFirst({
    where: eq(emailOtpGuards.email, email),
  });
  if (guard?.lockedUntil && guard.lockedUntil.getTime() > Date.now()) {
    throw new AuthError(429, 'OTP_LOCKED', '验证码错误次数过多，请 15 分钟后再试');
  }

  const [otp] = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, email),
        isNull(emailOtps.consumedAt),
        gt(emailOtps.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1);

  const actual = await sha256(code.trim() + pepper());
  if (!otp || !timingSafeEqualHex(actual, otp.codeHash)) {
    const failedCount = (guard?.failedCount ?? 0) + 1;
    const locked = failedCount >= 5;
    if (guard) {
      await db
        .update(emailOtpGuards)
        .set({
          failedCount: locked ? 0 : failedCount,
          lockedUntil: locked ? new Date(Date.now() + OTP_LOCK_MS) : null,
        })
        .where(eq(emailOtpGuards.email, email));
    } else {
      await db.insert(emailOtpGuards).values({
        email,
        failedCount: locked ? 0 : failedCount,
        lockedUntil: locked ? new Date(Date.now() + OTP_LOCK_MS) : null,
      });
    }
    throw new AuthError(
      400,
      'OTP_INVALID',
      locked ? '验证码错误次数过多，请 15 分钟后再试' : '邮箱验证码不正确',
    );
  }

  await db
    .update(emailOtps)
    .set({ consumedAt: new Date() })
    .where(eq(emailOtps.id, otp.id));
  if (guard) {
    await db
      .update(emailOtpGuards)
      .set({ failedCount: 0, lockedUntil: null })
      .where(eq(emailOtpGuards.email, email));
  } else {
    await db.insert(emailOtpGuards).values({
      email,
      failedCount: 0,
      lockedUntil: null,
    });
  }
}

async function findOrCreateUserByEmail(
  email: string,
  locale: AppLocale = DEFAULT_LOCALE,
) {
  const db = getDb();
  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (existing) return existing;

  const id = crypto.randomUUID();
  const name = (
    email.split('@')[0] || systemString(locale, 'defaultUser')
  ).slice(0, 64);
  const color = pickColorForKey(email);
  try {
    await db.insert(users).values({
      id,
      openId: `email:${email}`.slice(0, 128),
      email,
      name,
      avatarColor: color,
    });
  } catch {
    const retry = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (retry) return retry;
    throw new AuthError(500, 'USER_CREATE_FAILED', '创建账号失败');
  }

  const created = await db.query.users.findFirst({
    where: eq(users.id, id),
  });
  if (!created) throw new AuthError(500, 'USER_CREATE_FAILED', '创建账号失败');
  return created;
}

export async function openSession(userId: string): Promise<string> {
  const token = randomToken();
  const db = getDb();
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash: await sha256(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

export async function resolveSessionActor(token: string): Promise<Actor | null> {
  try {
    const tokenHash = await sha256(token);
    const cached = await readSessionCache(tokenHash);
    if (cached) return cached;

    const db = getDb();
    const session = await db.query.sessions.findFirst({
      where: eq(sessions.tokenHash, tokenHash),
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      return null;
    }
    const user = await db.query.users.findFirst({
      where: eq(users.id, session.userId),
    });
    if (!user || user.id.startsWith('guest:')) return null;
    const actor = actorFromUser(user);
    const ttlSec = Math.min(
      60,
      Math.max(1, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000)),
    );
    await writeSessionCache(tokenHash, actor, ttlSec);
    return actor;
  } catch {
    return null;
  }
}

export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) return;
  const tokenHash = await sha256(token);
  await deleteSessionCache(tokenHash);
  const db = getDb();
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.tokenHash, tokenHash));
}

export async function loginWithOtp(input: {
  email: string;
  code: string;
  password?: string;
  locale?: AppLocale;
}): Promise<{ token: string; actor: Actor }> {
  const email = normalizeEmail(input.email);
  await consumeEmailCode(email, input.code);
  const user = await findOrCreateUserByEmail(
    email,
    input.locale ?? DEFAULT_LOCALE,
  );
  if (input.password) {
    if (!passwordIsValid(input.password)) {
      throw new AuthError(400, 'VALIDATION_ERROR', '密码至少 8 位，且同时包含字母和数字');
    }
    const db = getDb();
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(input.password) })
      .where(eq(users.id, user.id));
  }
  const token = await openSession(user.id);
  return { token, actor: actorFromUser(user) };
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  captchaId: string;
  captchaCode: string;
}): Promise<{ token: string; actor: Actor }> {
  const email = normalizeEmail(input.email);
  await consumeCaptcha(input.captchaId, input.captchaCode);
  const db = getDb();
  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (!user) {
    throw new AuthError(400, 'INVALID_CREDENTIALS', '邮箱或密码不正确');
  }
  if (!user.passwordHash) {
    throw new AuthError(409, 'PASSWORD_NOT_SET', '尚未设置密码，请先使用验证码登录');
  }
  const matches = await verifyPassword(input.password, user.passwordHash);
  if (!matches) {
    throw new AuthError(400, 'INVALID_CREDENTIALS', '邮箱或密码不正确');
  }
  const token = await openSession(user.id);
  return { token, actor: actorFromUser(user) };
}

async function verifyGoogleIdToken(
  idToken: string,
  locale: AppLocale = DEFAULT_LOCALE,
): Promise<{
  sub: string;
  email: string;
  name: string;
}> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AuthError(400, 'GOOGLE_NOT_CONFIGURED', '尚未配置 Google 登录');
  }
  const response = await outboundFetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!response.ok) {
    throw new AuthError(401, 'GOOGLE_INVALID', 'Google 登录校验失败');
  }
  const payload = (await response.json()) as {
    aud?: string;
    email?: string;
    email_verified?: string | boolean;
    sub?: string;
    name?: string;
    iss?: string;
  };
  const verified =
    payload.email_verified === true || payload.email_verified === 'true';
  const issuerOk =
    payload.iss === 'accounts.google.com' ||
    payload.iss === 'https://accounts.google.com';
  if (!verified || !issuerOk || payload.aud !== clientId || !payload.email || !payload.sub) {
    throw new AuthError(401, 'GOOGLE_INVALID', 'Google 登录校验失败');
  }
  return {
    sub: payload.sub,
    email: normalizeEmail(payload.email),
    name: (
      payload.name ||
      payload.email.split('@')[0] ||
      systemString(locale, 'defaultUser')
    ).slice(0, 64),
  };
}

export async function loginWithGoogleProfile(profile: {
  sub: string;
  email: string;
  name: string;
}): Promise<{ token: string; actor: Actor }> {
  const db = getDb();
  const bySub = await db.query.users.findFirst({
    where: eq(users.googleSub, profile.sub),
  });
  const byEmail = bySub
    ? bySub
    : await db.query.users.findFirst({
        where: eq(users.email, profile.email),
      });

  let user = byEmail;
  if (user) {
    if (user.googleSub && user.googleSub !== profile.sub) {
      throw new AuthError(409, 'GOOGLE_CONFLICT', '该邮箱已绑定其他 Google 账号');
    }
    await db
      .update(users)
      .set({
        googleSub: profile.sub,
        name: user.name || profile.name,
        email: user.email || profile.email,
      })
      .where(eq(users.id, user.id));
    user = {
      ...user,
      googleSub: profile.sub,
      name: user.name || profile.name,
      email: user.email || profile.email,
    };
  } else {
    const id = crypto.randomUUID();
    const color = pickColorForKey(profile.sub);
    await db.insert(users).values({
      id,
      openId: `google:${profile.sub}`.slice(0, 128),
      email: profile.email,
      googleSub: profile.sub,
      name: profile.name,
      avatarColor: color,
    });
    const created = await db.query.users.findFirst({
      where: eq(users.id, id),
    });
    if (!created) throw new AuthError(500, 'USER_CREATE_FAILED', '创建账号失败');
    user = created;
  }

  const token = await openSession(user.id);
  return { token, actor: actorFromUser(user) };
}

export async function loginWithGoogleIdToken(
  idToken: string,
  locale: AppLocale = DEFAULT_LOCALE,
) {
  const profile = await verifyGoogleIdToken(idToken, locale);
  return loginWithGoogleProfile(profile);
}

export async function exchangeGoogleAuthCode(input: {
  code: string;
  redirectUri: string;
  locale?: AppLocale;
}): Promise<{ token: string; actor: Actor }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new AuthError(400, 'GOOGLE_NOT_CONFIGURED', '尚未配置 Google 登录');
  }

  const body = new URLSearchParams({
    code: input.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: input.redirectUri,
    grant_type: 'authorization_code',
  });
  const tokenRes = await outboundFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) {
    throw new AuthError(502, 'GOOGLE_TOKEN_FAILED', 'Google 授权换取令牌失败');
  }
  const tokenData = (await tokenRes.json()) as { id_token?: string };
  if (!tokenData.id_token) {
    throw new AuthError(502, 'GOOGLE_TOKEN_EMPTY', '未获取到 Google 身份令牌');
  }
  return loginWithGoogleIdToken(
    tokenData.id_token,
    input.locale ?? DEFAULT_LOCALE,
  );
}

export async function setPassword(
  userId: string,
  password: string,
  confirm: string,
): Promise<void> {
  if (password !== confirm) {
    throw new AuthError(400, 'VALIDATION_ERROR', '两次输入的密码不一致');
  }
  if (!passwordIsValid(password)) {
    throw new AuthError(400, 'VALIDATION_ERROR', '密码至少 8 位，且同时包含字母和数字');
  }
  const db = getDb();
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.id, userId));
}

export function googleAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleClientId(): string | null {
  return process.env.GOOGLE_CLIENT_ID?.trim() || null;
}
