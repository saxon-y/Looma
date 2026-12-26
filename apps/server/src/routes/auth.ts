import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { guestSessionSchema } from '@looma/shared';
import {
  exchangeGoogleAuthCode,
  googleAuthConfigured,
  googleClientId,
  issueCaptcha,
  loginWithGoogleIdToken,
  loginWithOtp,
  loginWithPassword,
  sendEmailCode,
  setPassword,
} from '../auth/account.js';
import { AuthError } from '../auth/crypto.js';
import { localeFromRequest } from '../i18n/locale.js';
import {
  clearAuthCookies,
  getCrossSiteCookieOptions,
  OAUTH_NONCE_COOKIE,
  OAUTH_RETURN_COOKIE,
  resolveActor,
  safeReturnPath,
  setGuestCookie,
  setUserSessionCookie,
  signGuestToken,
} from '../auth/index.js';

function localLoopbackAlias(host: string): string | null {
  if (host === '127.0.0.1' || host.startsWith('127.0.0.1:')) {
    return host.replace('127.0.0.1', 'localhost');
  }
  if (host === '[::1]' || host.startsWith('[::1]:')) {
    return host.replace('[::1]', 'localhost');
  }
  return null;
}

function getPublicOrigin(req: {
  headers: Record<string, string | string[] | undefined>;
  protocol: string;
}): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    return originHeader;
  }
  const forwardedProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol || 'http';
  const forwardedHost =
    typeof req.headers['x-original-host'] === 'string'
      ? req.headers['x-original-host']
      : typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : typeof req.headers.host === 'string'
          ? req.headers.host
          : 'localhost:3000';
  return `${forwardedProto}://${forwardedHost}`;
}

function sendAuthError(reply: FastifyReply, error: unknown) {
  if (error instanceof AuthError) {
    return reply.code(error.status).send({
      error: { code: error.code, message: error.message },
    });
  }
  throw error;
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/auth/config', async () => {
    return {
      data: {
        googleClientId: googleClientId(),
        googleConfigured: googleAuthConfigured(),
      },
    };
  });

  app.get('/api/auth/me', async (req) => {
    const actor = await resolveActor(req);
    return {
      data: {
        actor,
        googleConfigured: googleAuthConfigured(),
        googleClientId: googleClientId(),
      },
    };
  });

  app.post('/api/auth/captcha', async (_req, reply) => {
    try {
      return { data: await issueCaptcha() };
    } catch (error) {
      return sendAuthError(reply, error);
    }
  });

  app.post('/api/auth/email-code', async (req, reply) => {
    const body = (req.body ?? {}) as {
      email?: string;
      captchaId?: string;
      captchaCode?: string;
    };
    try {
      return {
        data: await sendEmailCode({
          email: body.email ?? '',
          captchaId: body.captchaId ?? '',
          captchaCode: body.captchaCode ?? '',
          locale: localeFromRequest(req),
        }),
      };
    } catch (error) {
      return sendAuthError(reply, error);
    }
  });

  app.post('/api/auth/login', async (req, reply) => {
    const body = (req.body ?? {}) as {
      mode?: 'otp' | 'password';
      email?: string;
      code?: string;
      password?: string;
      captchaId?: string;
      captchaCode?: string;
    };
    try {
      const result =
        body.mode === 'password'
          ? await loginWithPassword({
              email: body.email ?? '',
              password: body.password ?? '',
              captchaId: body.captchaId ?? '',
              captchaCode: body.captchaCode ?? '',
            })
          : await loginWithOtp({
              email: body.email ?? '',
              code: body.code ?? '',
              password: body.password,
              locale: localeFromRequest(req),
            });
      setUserSessionCookie(req, reply, result.token);
      return { data: { actor: result.actor } };
    } catch (error) {
      return sendAuthError(reply, error);
    }
  });

  app.post('/api/auth/google', async (req, reply) => {
    const body = (req.body ?? {}) as { idToken?: string };
    try {
      if (!body.idToken) {
        throw new AuthError(400, 'GOOGLE_INVALID', '缺少 Google 凭证');
      }
      const result = await loginWithGoogleIdToken(
        body.idToken,
        localeFromRequest(req),
      );
      setUserSessionCookie(req, reply, result.token);
      return { data: { actor: result.actor } };
    } catch (error) {
      return sendAuthError(reply, error);
    }
  });

  app.get('/api/oauth/google', async (req, reply) => {
    const clientId = googleClientId();
    if (!clientId || !googleAuthConfigured()) {
      return reply.code(503).send({
        error: { code: 'GOOGLE_UNAVAILABLE', message: 'Google 登录暂未配置' },
      });
    }

    const query = req.query as { returnTo?: string };
    const host = typeof req.headers.host === 'string' ? req.headers.host : '';
    const alias = localLoopbackAlias(host);
    if (alias) {
      const returnTo = safeReturnPath(query.returnTo);
      return reply.redirect(
        `http://${alias}/api/oauth/google?returnTo=${encodeURIComponent(returnTo)}`,
      );
    }
    const nonce = crypto.randomBytes(16).toString('hex');
    const origin = getPublicOrigin(req);
    const redirectUri = `${origin}/api/oauth/google/callback`;
    const returnTo = safeReturnPath(query.returnTo);

    reply.setCookie(
      OAUTH_NONCE_COOKIE,
      nonce,
      getCrossSiteCookieOptions(req, 600),
    );
    reply.setCookie(
      OAUTH_RETURN_COOKIE,
      returnTo,
      getCrossSiteCookieOptions(req, 600),
    );

    const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    target.searchParams.set('client_id', clientId);
    target.searchParams.set('redirect_uri', redirectUri);
    target.searchParams.set('response_type', 'code');
    target.searchParams.set('scope', 'openid email profile');
    target.searchParams.set('state', nonce);
    target.searchParams.set('prompt', 'select_account');
    return reply.redirect(target.toString());
  });

  app.get('/api/oauth/google/callback', async (req, reply) => {
    const query = req.query as { code?: string; state?: string; error?: string };
    if (query.error || !query.code || !query.state) {
      return reply.redirect('/login?error=google');
    }

    const expectedNonce = req.cookies[OAUTH_NONCE_COOKIE];
    if (!expectedNonce || expectedNonce !== query.state) {
      return reply.code(403).send({
        error: { code: 'STATE_MISMATCH', message: '登录防重放校验未通过，请重新登录' },
      });
    }

    const returnTo = safeReturnPath(req.cookies[OAUTH_RETURN_COOKIE]);
    reply.clearCookie(OAUTH_NONCE_COOKIE, { path: '/' });
    reply.clearCookie(OAUTH_RETURN_COOKIE, { path: '/' });

    try {
      const origin = getPublicOrigin(req);
      const result = await exchangeGoogleAuthCode({
        code: query.code,
        redirectUri: `${origin}/api/oauth/google/callback`,
        locale: localeFromRequest(req),
      });
      setUserSessionCookie(req, reply, result.token);
      return reply.redirect(returnTo);
    } catch (error) {
      console.error(
        '[oauth] google callback failed',
        error instanceof Error ? error.message : error,
      );
      return reply.redirect('/login?error=google');
    }
  });

  app.post('/api/account/password', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor || actor.type !== 'user') {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录后再设置密码' },
      });
    }
    const body = (req.body ?? {}) as { password?: string; confirm?: string };
    try {
      await setPassword(actor.id, body.password ?? '', body.confirm ?? '');
      return { data: { ok: true } };
    } catch (error) {
      return sendAuthError(reply, error);
    }
  });

  app.post('/api/auth/guest', async (req, reply) => {
    const parsed = guestSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '昵称格式无效',
        },
      });
    }

    const { token, actor } = await signGuestToken(parsed.data.nickname);
    setGuestCookie(req, reply, token);
    return {
      data: {
        actor,
        token,
      },
    };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await clearAuthCookies(req, reply);
    return { data: { ok: true } };
  });
}
