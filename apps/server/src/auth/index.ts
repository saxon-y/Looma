import crypto from 'node:crypto';
import '@fastify/cookie';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { SignJWT, jwtVerify } from 'jose';
import { nanoid } from 'nanoid';
import { pickColorForKey, type Actor } from '@looma/shared';
import { getDb } from '../db/index.js';
import { users } from '../db/schema.js';

export const MANUS_SESSION_COOKIE = 'webdev_app_session';
export const GUEST_SESSION_COOKIE = 'looma_guest_session';
export const OAUTH_NONCE_COOKIE = 'looma_oauth_nonce';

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

interface ManusJwtPayload {
  openId?: string;
  appId?: string;
  name?: string;
  email?: string;
}

interface GuestJwtPayload {
  kind?: string;
  guestId?: string;
  name?: string;
  color?: string;
}

async function fetchManusUserWithJwt(jwtToken: string): Promise<{
  openId: string;
  name: string;
  email: string | null;
  teamRole: string | null;
} | null> {
  const apiUrl = process.env.MANUS_OAUTH_API_URL;
  const projectId = process.env.MANUS_PROJECT_ID;
  if (!apiUrl || !projectId) return null;

  try {
    const res = await fetch(
      `${apiUrl}/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jwtToken, projectId }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      openId?: string;
      name?: string;
      email?: string;
      teamRole?: string | null;
    };
    if (!data.openId) return null;
    return {
      openId: data.openId,
      name: data.name || '协作成员',
      email: data.email || null,
      teamRole: data.teamRole && data.teamRole.trim() ? data.teamRole.trim() : null,
    };
  } catch {
    return null;
  }
}

export async function upsertManusUser(profile: {
  openId: string;
  name: string;
  email?: string | null;
  teamRole?: string | null;
}): Promise<Actor> {
  const db = getDb();
  const existing = await db.query.users.findFirst({
    where: eq(users.openId, profile.openId),
  });

  if (existing) {
    return {
      type: 'user',
      id: existing.id,
      name: existing.name,
      email: existing.email,
      color: existing.avatarColor,
    };
  }

  const id = crypto.randomUUID();
  const color = pickColorForKey(profile.openId);
  try {
    await db.insert(users).values({
      id,
      openId: profile.openId,
      name: profile.name.slice(0, 64) || '协作成员',
      email: profile.email ?? null,
      avatarColor: color,
      teamRole: profile.teamRole ?? null,
    });
    return {
      type: 'user',
      id,
      name: profile.name.slice(0, 64) || '协作成员',
      email: profile.email ?? null,
      color,
    };
  } catch {
    const retry = await db.query.users.findFirst({
      where: eq(users.openId, profile.openId),
    });
    if (retry) {
      return {
        type: 'user',
        id: retry.id,
        name: retry.name,
        email: retry.email,
        color: retry.avatarColor,
      };
    }
    throw new Error('Failed to sync authenticated user');
  }
}

export async function verifyManusSessionToken(token: string): Promise<Actor | null> {
  try {
    const { payload } = await jwtVerify<ManusJwtPayload>(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const projectId = process.env.MANUS_PROJECT_ID;
    if (projectId && payload.appId && payload.appId !== projectId) {
      return null;
    }
    if (!payload.openId) return null;

    const db = getDb();
    const existing = await db.query.users.findFirst({
      where: eq(users.openId, payload.openId),
    });
    if (existing) {
      return {
        type: 'user',
        id: existing.id,
        name: existing.name,
        email: existing.email,
        color: existing.avatarColor,
      };
    }

    // First-time gateway/Preview JWT sync
    const remote = await fetchManusUserWithJwt(token);
    if (remote && remote.openId === payload.openId) {
      return upsertManusUser(remote);
    }

    return upsertManusUser({
      openId: payload.openId,
      name: payload.name || process.env.OWNER_NAME || '协作成员',
      email: payload.email ?? null,
      teamRole: null,
    });
  } catch {
    return null;
  }
}

export async function signManusSessionToken(profile: {
  openId: string;
  name: string;
  email?: string | null;
}): Promise<string> {
  return new SignJWT({
    openId: profile.openId,
    appId: process.env.MANUS_PROJECT_ID || 'looma',
    name: profile.name,
    email: profile.email ?? undefined,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getJwtSecretBytes());
}

export async function signGuestToken(nickname: string): Promise<{
  token: string;
  actor: Actor;
}> {
  const guestId = `guest:${nanoid(12)}`;
  const color = pickColorForKey(guestId);
  const cleanName = nickname.trim().slice(0, 32);

  // Persist lightweight guest identity row so documents.owner_id FK succeeds seamlessly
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

  // 1. Prefer Manus OAuth user session cookie
  if (cookies[MANUS_SESSION_COOKIE]) {
    const userActor = await verifyManusSessionToken(cookies[MANUS_SESSION_COOKIE]);
    if (userActor) return userActor;
  }

  // 2. Check Authorization Bearer or explicit WS token (guest or user)
  const bearer =
    explicitToken ||
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

  if (bearer) {
    const asGuest = await verifyGuestToken(bearer);
    if (asGuest) return asGuest;
    const asUser = await verifyManusSessionToken(bearer);
    if (asUser) return asUser;
  }

  // 3. Fallback to guest session cookie
  if (cookies[GUEST_SESSION_COOKIE]) {
    const guestActor = await verifyGuestToken(cookies[GUEST_SESSION_COOKIE]);
    if (guestActor) return guestActor;
  }

  return null;
}

export async function resolveActor(req: FastifyRequest): Promise<Actor | null> {
  return resolveActorFromRaw(
    req.headers.cookie,
    req.headers.authorization,
  );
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

export function setManusSessionCookie(
  req: FastifyRequest,
  reply: FastifyReply,
  token: string,
): void {
  reply.setCookie(
    MANUS_SESSION_COOKIE,
    token,
    getCrossSiteCookieOptions(req, 60 * 60 * 24 * 30),
  );
}
