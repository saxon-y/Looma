import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { guestSessionSchema } from '@looma/shared';
import {
  getCrossSiteCookieOptions,
  GUEST_SESSION_COOKIE,
  MANUS_SESSION_COOKIE,
  OAUTH_NONCE_COOKIE,
  resolveActor,
  setGuestCookie,
  setManusSessionCookie,
  signGuestToken,
  signManusSessionToken,
  upsertManusUser,
} from '../auth/index.js';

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

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/auth/me', async (req) => {
    const actor = await resolveActor(req);
    const oauthConfigured = Boolean(
      process.env.MANUS_OAUTH_PORTAL_URL && process.env.MANUS_PROJECT_ID,
    );
    return {
      data: {
        actor,
        oauthConfigured,
      },
    };
  });

  app.get('/api/oauth/login', async (req, reply) => {
    const portalUrl = process.env.MANUS_OAUTH_PORTAL_URL;
    const projectId = process.env.MANUS_PROJECT_ID;
    if (!portalUrl || !projectId) {
      return reply.code(503).send({
        error: { code: 'OAUTH_UNAVAILABLE', message: '登录服务暂未配置' },
      });
    }

    const nonce = crypto.randomBytes(16).toString('hex');
    const origin = getPublicOrigin(req);
    const redirectUri = `${origin}/api/oauth/callback`;
    const state = Buffer.from(
      JSON.stringify({ redirectUri, nonce }),
      'utf8',
    ).toString('base64');

    reply.setCookie(
      OAUTH_NONCE_COOKIE,
      nonce,
      getCrossSiteCookieOptions(req, 600),
    );

    const target = new URL(`${portalUrl}/app-auth`);
    target.searchParams.set('appId', projectId);
    target.searchParams.set('redirectUri', redirectUri);
    target.searchParams.set('state', state);
    target.searchParams.set('responseType', 'code');
    return reply.redirect(target.toString());
  });

  app.get('/api/oauth/callback', async (req, reply) => {
    const query = req.query as { code?: string; state?: string };
    const apiUrl = process.env.MANUS_OAUTH_API_URL;
    const projectId = process.env.MANUS_PROJECT_ID;

    if (!query.code || !query.state || !apiUrl || !projectId) {
      return reply.code(400).send({
        error: { code: 'INVALID_CALLBACK', message: '无效的登录回调参数' },
      });
    }

    let parsedState: { redirectUri?: string; nonce?: string };
    try {
      parsedState = JSON.parse(
        Buffer.from(query.state, 'base64').toString('utf8'),
      ) as { redirectUri?: string; nonce?: string };
    } catch {
      return reply.code(400).send({
        error: { code: 'INVALID_STATE', message: '登录状态校验失败' },
      });
    }

    const expectedNonce = req.cookies[OAUTH_NONCE_COOKIE];
    if (!expectedNonce || !parsedState.nonce || expectedNonce !== parsedState.nonce) {
      return reply.code(403).send({
        error: { code: 'STATE_MISMATCH', message: '登录防重放校验未通过，请重新登录' },
      });
    }

    reply.clearCookie(OAUTH_NONCE_COOKIE, { path: '/' });

    try {
      const tokenRes = await fetch(
        `${apiUrl}/webdev.v1.WebDevAuthPublicService/ExchangeToken`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            clientId: projectId,
            grantType: 'authorization_code',
            code: query.code,
            redirectUri: parsedState.redirectUri,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!tokenRes.ok) {
        return reply.code(502).send({
          error: { code: 'TOKEN_EXCHANGE_FAILED', message: '授权换取令牌失败' },
        });
      }
      const tokenData = (await tokenRes.json()) as { accessToken?: string };
      if (!tokenData.accessToken) {
        return reply.code(502).send({
          error: { code: 'TOKEN_EMPTY', message: '未获取到访问令牌' },
        });
      }

      const infoRes = await fetch(
        `${apiUrl}/webdev.v1.WebDevAuthPublicService/GetUserInfo`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accessToken: tokenData.accessToken }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!infoRes.ok) {
        return reply.code(502).send({
          error: { code: 'USERINFO_FAILED', message: '获取用户信息失败' },
        });
      }
      const info = (await infoRes.json()) as {
        openId?: string;
        name?: string;
        email?: string;
        teamRole?: string | null;
      };
      if (!info.openId) {
        return reply.code(502).send({
          error: { code: 'USERINFO_EMPTY', message: '用户标识为空' },
        });
      }

      const actor = await upsertManusUser({
        openId: info.openId,
        name: info.name || '协作成员',
        email: info.email ?? null,
        teamRole: info.teamRole ?? null,
      });

      const jwt = await signManusSessionToken({
        openId: info.openId,
        name: actor.name,
        email: actor.email,
      });
      setManusSessionCookie(req, reply, jwt);
      return reply.redirect('/');
    } catch {
      return reply.code(502).send({
        error: { code: 'OAUTH_ERROR', message: '登录服务通信异常' },
      });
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
    const opts = getCrossSiteCookieOptions(req, 0);
    reply.clearCookie(MANUS_SESSION_COOKIE, opts);
    reply.clearCookie(GUEST_SESSION_COOKIE, opts);
    return { data: { ok: true } };
  });
}
