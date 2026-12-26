import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { registerByEmail, sessionCookie } from './auth-helper.js';

describe('Email registration and session auth', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createApp({
      enableFrontend: false,
      enableWebSocket: false,
      logger: false,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates an account with email OTP and rejects guest workspace access', async () => {
    const email = `register-${Date.now()}@example.com`;
    const owner = await registerByEmail(app, email);

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: sessionCookie(owner.cookie),
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.actor.email).toBe(email);

    const guest = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '路人' },
    });
    const guestDenied = await app.inject({
      method: 'POST',
      url: '/api/documents',
      headers: { authorization: `Bearer ${guest.json().data.token}` },
      payload: { title: '访客不应创建' },
    });
    expect(guestDenied.statusCode).toBe(401);
  });

  it('does not treat a stolen guest nickname as another guest identity', async () => {
    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '同名访客' },
    });
    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '同名访客' },
    });
    expect(first.json().data.actor.id).not.toBe(second.json().data.actor.id);

    const forged = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: 'Bearer guest:not-a-real-token' },
    });
    expect(forged.json().data.actor).toBeNull();
  });
});
