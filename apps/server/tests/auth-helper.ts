import type { FastifyInstance } from 'fastify';

export async function registerByEmail(
  app: FastifyInstance,
  email: string,
): Promise<{ cookie: string; actorId: string }> {
  const captcha = await app.inject({ method: 'POST', url: '/api/auth/captcha' });
  const challenge = captcha.json().data as { id: string; answer: string };
  const sent = await app.inject({
    method: 'POST',
    url: '/api/auth/email-code',
    payload: {
      email,
      captchaId: challenge.id,
      captchaCode: challenge.answer,
    },
  });
  if (sent.statusCode !== 200) {
    throw new Error(`email-code failed: ${sent.body}`);
  }
  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: {
      mode: 'otp',
      email,
      code: sent.json().data.devCode,
    },
  });
  if (login.statusCode !== 200) {
    throw new Error(`login failed: ${login.body}`);
  }
  const cookie = login.cookies.find((item) => item.name === 'looma_session')?.value;
  if (!cookie) throw new Error('missing session cookie');
  return { cookie, actorId: login.json().data.actor.id as string };
}

export function sessionCookie(cookie: string) {
  return { looma_session: cookie };
}
