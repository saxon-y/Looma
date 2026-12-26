import '@fastify/cookie';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import { nanoid } from 'nanoid';
import { pickColorForKey, type Actor } from '@looma/shared';
import { getDb } from '../db/index.js';
import { users } from '../db/schema.js';
import { resolveSessionActor, revokeSession, SESSION_TTL_SEC } from './account.js';

export const USER_SESSION_COOKIE = 'looma_session';
export const GUEST_SESSION_COOKIE = 'looma_guest_session';
export const OAUTH_NONCE_COOKIE = 'looma_oauth_nonce';
export const OAUTH_RETURN_COOKIE = 'looma_oauth_return';

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.MANUS_JWT_SECRET || 'local-dev-looma-secret-change-in-prod';
  return new TextEncoder().encode(secret);
}

export function getCrossSiteCookieOptions(req: FastifyRequest, maxAgeSec: number) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const host = req.headers.host || '';
  const isLocalHttp =
    !forwardedProto &&
    (host.startsWith('127.0.0.1') || host.startsWith('localhost'));

  if (isLocalHttp) {
    return {
      httpOnly: true,
      path: '/',
      sameSite: 'lax' as const,
      secure: false,
      maxAge: maxAgeSec,
    };
  }

  return {
    httpOnly: true,
    path: '/',
    sameSite: 'none' as const,
    secure: true,
    maxAge: maxAgeSec,
  };
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

interface GuestJwtPayload {
  kind?: string;
  guestId?: string;
  name?: string;
  color?: string;
}

export async function signGuestToken(nickname: string): Promise<{
  token: string;
  actor: Actor;
}> {
  const guestId = `guest:${nanoid(12)}`;
  const color = pickColorForKey(guestId);
  const cleanName = nickname.trim().slice(0, 32);

  const db = getDb();
  await db
    .insert(users)
    .values({
      id: guestId,
      openId: guestId,
      name: cleanName,
      email: null,
      avatarColor: color,
      teamRole: null,
    })
    .onDuplicateKeyUpdate({ set: { name: cleanName } });

  const token = await new SignJWT({
    kind: 'guest',
    guestId,
    name: cleanName,
    color,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecretBytes());

  return {
    token,
    actor: {
      type: 'guest',
      id: guestId,
      name: cleanName,
      color,
    },
  };
}

export async function verifyGuestToken(token: string): Promise<Actor | null> {
  try {
    const { payload } = await jwtVerify<GuestJwtPayload>(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    if (payload.kind !== 'guest' || !payload.guestId || !payload.name) {
      return null;
    }
    return {
      type: 'guest',
      id: payload.guestId,
      name: payload.name,
      color: payload.color || pickColorForKey(payload.guestId),
    };
  } catch {
    return null;
  }
}

export async function resolveActorFromRaw(
  cookieHeader?: string,
  authHeader?: string,
  explicitToken?: string,
): Promise<Actor | null> {
  const cookies = parseCookieHeader(cookieHeader);

  if (cookies[USER_SESSION_COOKIE]) {
    const userActor = await resolveSessionActor(cookies[USER_SESSION_COOKIE]);
    if (userActor) return userActor;
  }

  const bearer =
    explicitToken ||
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

  if (bearer) {
    const asGuest = await verifyGuestToken(bearer);
    if (asGuest) return asGuest;
    const asUser = await resolveSessionActor(bearer);
    if (asUser) return asUser;
  }

  if (cookies[GUEST_SESSION_COOKIE]) {
    const guestActor = await verifyGuestToken(cookies[GUEST_SESSION_COOKIE]);
    if (guestActor) return guestActor;
  }

  return null;
}

export async function resolveActor(req: FastifyRequest): Promise<Actor | null> {
  return resolveActorFromRaw(req.headers.cookie, req.headers.authorization);
}

export function setGuestCookie(
  req: FastifyRequest,
  reply: FastifyReply,
  token: string,
): void {
  reply.setCookie(
    GUEST_SESSION_COOKIE,
    token,
    getCrossSiteCookieOptions(req, 60 * 60 * 24 * 7),
  );
}

export function setUserSessionCookie(
  req: FastifyRequest,
  reply: FastifyReply,
  token: string,
): void {
  reply.setCookie(
    USER_SESSION_COOKIE,
    token,
    getCrossSiteCookieOptions(req, SESSION_TTL_SEC),
  );
}

export async function clearAuthCookies(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const cookies = parseCookieHeader(req.headers.cookie);
  await revokeSession(cookies[USER_SESSION_COOKIE]);
  const opts = getCrossSiteCookieOptions(req, 0);
  reply.clearCookie(USER_SESSION_COOKIE, opts);
  reply.clearCookie(GUEST_SESSION_COOKIE, opts);
}

export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string') return '/app';
  if (!value.startsWith('/') || value.startsWith('//')) return '/app';
  return value;
}
