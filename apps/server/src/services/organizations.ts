import { randomUUID } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  isOrganizationAdmin,
  type OrganizationDetailDTO,
  type OrganizationInviteDTO,
  type OrganizationMemberDTO,
  type OrganizationRole,
  type OrganizationStatus,
  type OrganizationSummaryDTO,
  type PlanStatus,
  type WorkspaceSummaryDTO,
} from '@looma/shared';
import { normalizeEmail } from '../auth/crypto.js';
import { getDb } from '../db/index.js';
import {
  documents,
  organizationInvites,
  organizationMembers,
  organizations,
  subscriptions,
  users,
  type OrganizationInviteRow,
  type OrganizationMemberRow,
  type OrganizationRow,
} from '../db/schema.js';
import {
  BillingError,
  ensureQuotaAccounts,
  listQuotaBalances,
} from './billing.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function asOrgRole(value: string): OrganizationRole {
  if (value === 'owner' || value === 'admin') return value;
  return 'member';
}

function asOrgStatus(value: string): OrganizationStatus {
  return value === 'suspended' ? 'suspended' : 'active';
}

function asPlanStatus(value: string | null | undefined): PlanStatus {
  if (value === 'past_due' || value === 'canceled') return value;
  return 'active';
}

function slugifyName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'org'}-${nanoid(6).toLowerCase()}`;
}

async function countActiveSeats(orgId: string): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ userId: organizationMembers.userId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.orgId, orgId),
        eq(organizationMembers.status, 'active'),
      ),
    );
  return rows.length;
}

async function loadOrgSubscription(orgId: string) {
  const db = getDb();
  return db.query.subscriptions.findFirst({
    where: and(
      eq(subscriptions.subjectType, 'organization'),
      eq(subscriptions.subjectId, orgId),
    ),
  });
}

export async function getActiveMembership(
  orgId: string,
  userId: string,
): Promise<OrganizationMemberRow | null> {
  const db = getDb();
  const row = await db.query.organizationMembers.findFirst({
    where: and(
      eq(organizationMembers.orgId, orgId),
      eq(organizationMembers.userId, userId),
    ),
  });
  if (!row || row.status !== 'active') return null;
  return row;
}

export async function requireActiveMembership(
  orgId: string,
  userId: string,
): Promise<{ org: OrganizationRow; member: OrganizationMemberRow }> {
  const db = getDb();
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, orgId),
  });
  if (!org || org.status !== 'active') {
    throw new BillingError(404, 'ORG_NOT_FOUND', '企业不存在或已停用');
  }
  const member = await getActiveMembership(orgId, userId);
  if (!member) {
    throw new BillingError(403, 'ORG_FORBIDDEN', '你还不是该企业成员');
  }
  return { org, member };
}

export async function requireOrgAdmin(
  orgId: string,
  userId: string,
): Promise<{ org: OrganizationRow; member: OrganizationMemberRow }> {
  const access = await requireActiveMembership(orgId, userId);
  if (!isOrganizationAdmin(asOrgRole(access.member.role))) {
    throw new BillingError(403, 'ORG_FORBIDDEN', '需要企业管理员权限');
  }
  return access;
}

async function toSummary(
  org: OrganizationRow,
  role: OrganizationRole,
): Promise<OrganizationSummaryDTO> {
  const sub = await loadOrgSubscription(org.id);
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    ownerUserId: org.ownerUserId,
    status: asOrgStatus(org.status),
    role,
    plan: 'enterprise',
    planStatus: asPlanStatus(sub?.status),
    seatLimit: sub?.seatLimit ?? null,
    seatUsed: await countActiveSeats(org.id),
    createdAt: org.createdAt.toISOString(),
  };
}

function toInviteDTO(row: OrganizationInviteRow): OrganizationInviteDTO {
  return {
    id: row.id,
    orgId: row.orgId,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'member',
    token: row.token,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUserWorkspaces(
  userId: string,
  userName: string,
): Promise<WorkspaceSummaryDTO[]> {
  const db = getDb();
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  const personalPlan = user?.personalPlan === 'pro' ? 'pro' : 'free';
  const memberships = await db
    .select({
      orgId: organizationMembers.orgId,
      role: organizationMembers.role,
      name: organizations.name,
      status: organizations.status,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizationMembers.orgId, organizations.id))
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, 'active'),
      ),
    );

  return [
    {
      type: 'personal',
      id: userId,
      name: userName,
      plan: personalPlan,
      role: 'owner',
      organizationId: null,
    },
    ...memberships
      .filter((row) => row.status === 'active')
      .map((row) => ({
        type: 'organization' as const,
        id: row.orgId,
        name: row.name,
        plan: 'enterprise' as const,
        role: asOrgRole(row.role),
        organizationId: row.orgId,
      })),
  ];
}

export async function createOrganization(
  userId: string,
  name: string,
): Promise<OrganizationSummaryDTO> {
  const db = getDb();
  const id = randomUUID();
  const slug = slugifyName(name);
  await db.insert(organizations).values({
    id,
    name: name.trim(),
    slug,
    ownerUserId: userId,
    status: 'active',
  });
  await db.insert(organizationMembers).values({
    orgId: id,
    userId,
    role: 'owner',
    status: 'active',
  });
  await db.insert(subscriptions).values({
    id: randomUUID(),
    subjectType: 'organization',
    subjectId: id,
    plan: 'enterprise',
    status: 'active',
    seatLimit: null,
  });
  await ensureQuotaAccounts('organization', id);
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, id),
  });
  if (!org) throw new BillingError(500, 'ORG_CREATE_FAILED', '创建企业失败');
  return toSummary(org, 'owner');
}

export async function getOrganizationDetail(
  orgId: string,
  userId: string,
): Promise<OrganizationDetailDTO> {
  const { org, member } = await requireActiveMembership(orgId, userId);
  const db = getDb();
  const memberRows = await db
    .select({
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      status: organizationMembers.status,
      createdAt: organizationMembers.createdAt,
      name: users.name,
      email: users.email,
      avatarColor: users.avatarColor,
    })
    .from(organizationMembers)
    .innerJoin(users, eq(organizationMembers.userId, users.id))
    .where(
      and(
        eq(organizationMembers.orgId, orgId),
        eq(organizationMembers.status, 'active'),
      ),
    );

  const members: OrganizationMemberDTO[] = memberRows.map((row) => ({
    userId: row.userId,
    name: row.name,
    email: row.email ?? '',
    avatarColor: row.avatarColor,
    role: asOrgRole(row.role),
    status: 'active',
    createdAt: row.createdAt.toISOString(),
  }));

  const inviteRows = isOrganizationAdmin(asOrgRole(member.role))
    ? await db
        .select()
        .from(organizationInvites)
        .where(
          and(
            eq(organizationInvites.orgId, orgId),
            isNull(organizationInvites.acceptedAt),
          ),
        )
        .orderBy(desc(organizationInvites.createdAt))
    : [];

  return {
    ...(await toSummary(org, asOrgRole(member.role))),
    members,
    invites: inviteRows
      .filter((row) => row.expiresAt.getTime() > Date.now())
      .map(toInviteDTO),
    quotas: await listQuotaBalances('organization', orgId),
  };
}

export async function renameOrganization(
  orgId: string,
  userId: string,
  name: string,
): Promise<OrganizationSummaryDTO> {
  const { member } = await requireOrgAdmin(orgId, userId);
  const db = getDb();
  await db
    .update(organizations)
    .set({ name: name.trim(), updatedAt: new Date() })
    .where(eq(organizations.id, orgId));
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, orgId),
  });
  if (!org) throw new BillingError(404, 'ORG_NOT_FOUND', '企业不存在或已停用');
  return toSummary(org, asOrgRole(member.role));
}

async function assertSeatAvailable(orgId: string): Promise<void> {
  const sub = await loadOrgSubscription(orgId);
  if (sub?.seatLimit == null) return;
  const used = await countActiveSeats(orgId);
  const pending = await getDb()
    .select({ id: organizationInvites.id })
    .from(organizationInvites)
    .where(
      and(
        eq(organizationInvites.orgId, orgId),
        isNull(organizationInvites.acceptedAt),
      ),
    );
  const pendingOpen = pending.length;
  if (used + pendingOpen >= sub.seatLimit) {
    throw new BillingError(409, 'ORG_SEAT_LIMIT', '企业席位已满');
  }
}

export async function inviteOrganizationMember(
  orgId: string,
  actorUserId: string,
  emailRaw: string,
  role: 'admin' | 'member',
): Promise<OrganizationInviteDTO> {
  const { member } = await requireOrgAdmin(orgId, actorUserId);
  if (role === 'admin' && member.role !== 'owner') {
    throw new BillingError(403, 'ORG_FORBIDDEN', '只有企业所有者可以邀请管理员');
  }
  const email = normalizeEmail(emailRaw);
  const db = getDb();
  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (existingUser) {
    const existingMember = await getActiveMembership(orgId, existingUser.id);
    if (existingMember) {
      throw new BillingError(409, 'ORG_ALREADY_MEMBER', '该用户已是企业成员');
    }
  }

  const openInvite = await db.query.organizationInvites.findFirst({
    where: and(
      eq(organizationInvites.orgId, orgId),
      eq(organizationInvites.email, email),
      isNull(organizationInvites.acceptedAt),
    ),
  });
  if (openInvite && openInvite.expiresAt.getTime() > Date.now()) {
    return toInviteDTO(openInvite);
  }

  await assertSeatAvailable(orgId);
  const invite: OrganizationInviteRow = {
    id: randomUUID(),
    orgId,
    email,
    role,
    token: nanoid(24),
    invitedBy: actorUserId,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    acceptedAt: null,
    acceptedBy: null,
    createdAt: new Date(),
  };
  await db.insert(organizationInvites).values(invite);
  return toInviteDTO(invite);
}

export async function getInvitePreview(token: string): Promise<{
  orgId: string;
  orgName: string;
  email: string;
  role: 'admin' | 'member';
  expiresAt: string;
  accepted: boolean;
}> {
  const db = getDb();
  const invite = await db.query.organizationInvites.findFirst({
    where: eq(organizationInvites.token, token),
  });
  if (!invite) {
    throw new BillingError(404, 'ORG_INVITE_NOT_FOUND', '邀请不存在或已失效');
  }
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, invite.orgId),
  });
  if (!org) {
    throw new BillingError(404, 'ORG_NOT_FOUND', '企业不存在或已停用');
  }
  return {
    orgId: org.id,
    orgName: org.name,
    email: invite.email,
    role: invite.role === 'admin' ? 'admin' : 'member',
    expiresAt: invite.expiresAt.toISOString(),
    accepted: Boolean(invite.acceptedAt),
  };
}

export async function acceptOrganizationInvite(
  token: string,
  userId: string,
  userEmail: string | null | undefined,
): Promise<OrganizationSummaryDTO> {
  const db = getDb();
  const invite = await db.query.organizationInvites.findFirst({
    where: eq(organizationInvites.token, token),
  });
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
    throw new BillingError(404, 'ORG_INVITE_NOT_FOUND', '邀请不存在或已失效');
  }
  if (!userEmail || normalizeEmail(userEmail) !== invite.email) {
    throw new BillingError(403, 'ORG_INVITE_EMAIL_MISMATCH', '请使用被邀请的邮箱登录后再接受邀请');
  }
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, invite.orgId),
  });
  if (!org || org.status !== 'active') {
    throw new BillingError(404, 'ORG_NOT_FOUND', '企业不存在或已停用');
  }

  const existing = await db.query.organizationMembers.findFirst({
    where: and(
      eq(organizationMembers.orgId, invite.orgId),
      eq(organizationMembers.userId, userId),
    ),
  });
  if (existing?.status === 'active') {
    await db
      .update(organizationInvites)
      .set({ acceptedAt: new Date(), acceptedBy: userId })
      .where(eq(organizationInvites.id, invite.id));
    return toSummary(org, asOrgRole(existing.role));
  }

  const sub = await loadOrgSubscription(invite.orgId);
  if (sub?.seatLimit != null) {
    const used = await countActiveSeats(invite.orgId);
    if (used >= sub.seatLimit) {
      throw new BillingError(409, 'ORG_SEAT_LIMIT', '企业席位已满');
    }
  }

  if (existing) {
    await db
      .update(organizationMembers)
      .set({
        role: invite.role === 'admin' ? 'admin' : 'member',
        status: 'active',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(organizationMembers.orgId, invite.orgId),
          eq(organizationMembers.userId, userId),
        ),
      );
  } else {
    await db.insert(organizationMembers).values({
      orgId: invite.orgId,
      userId,
      role: invite.role === 'admin' ? 'admin' : 'member',
      status: 'active',
    });
  }

  await db
    .update(organizationInvites)
    .set({ acceptedAt: new Date(), acceptedBy: userId })
    .where(eq(organizationInvites.id, invite.id));

  return toSummary(org, invite.role === 'admin' ? 'admin' : 'member');
}

export async function updateOrganizationMemberRole(
  orgId: string,
  actorUserId: string,
  targetUserId: string,
  role: 'admin' | 'member',
): Promise<void> {
  const { org, member } = await requireOrgAdmin(orgId, actorUserId);
  if (member.role !== 'owner') {
    throw new BillingError(403, 'ORG_FORBIDDEN', '只有企业所有者可以调整角色');
  }
  if (targetUserId === org.ownerUserId) {
    throw new BillingError(400, 'ORG_OWNER_LOCKED', '不能修改企业所有者角色');
  }
  const target = await getActiveMembership(orgId, targetUserId);
  if (!target) {
    throw new BillingError(404, 'ORG_MEMBER_NOT_FOUND', '成员不存在');
  }
  const db = getDb();
  await db
    .update(organizationMembers)
    .set({ role, updatedAt: new Date() })
    .where(
      and(
        eq(organizationMembers.orgId, orgId),
        eq(organizationMembers.userId, targetUserId),
      ),
    );
}

export async function removeOrganizationMember(
  orgId: string,
  actorUserId: string,
  targetUserId: string,
): Promise<void> {
  const { org, member } = await requireOrgAdmin(orgId, actorUserId);
  if (targetUserId === org.ownerUserId) {
    throw new BillingError(400, 'ORG_OWNER_LOCKED', '不能移除企业所有者');
  }
  const target = await getActiveMembership(orgId, targetUserId);
  if (!target) {
    throw new BillingError(404, 'ORG_MEMBER_NOT_FOUND', '成员不存在');
  }
  if (target.role === 'admin' && member.role !== 'owner') {
    throw new BillingError(403, 'ORG_FORBIDDEN', '只有企业所有者可以移除管理员');
  }

  const db = getDb();
  await db
    .update(organizationMembers)
    .set({ status: 'removed', updatedAt: new Date() })
    .where(
      and(
        eq(organizationMembers.orgId, orgId),
        eq(organizationMembers.userId, targetUserId),
      ),
    );
  await db
    .update(documents)
    .set({ ownerId: org.ownerUserId, updatedAt: new Date() })
    .where(
      and(
        eq(documents.workspaceType, 'organization'),
        eq(documents.workspaceId, orgId),
        eq(documents.ownerId, targetUserId),
      ),
    );
}

export async function revokeOrganizationInvite(
  orgId: string,
  actorUserId: string,
  inviteId: string,
): Promise<void> {
  await requireOrgAdmin(orgId, actorUserId);
  const db = getDb();
  const invite = await db.query.organizationInvites.findFirst({
    where: and(
      eq(organizationInvites.id, inviteId),
      eq(organizationInvites.orgId, orgId),
    ),
  });
  if (!invite || invite.acceptedAt) {
    throw new BillingError(404, 'ORG_INVITE_NOT_FOUND', '邀请不存在或已失效');
  }
  await db
    .delete(organizationInvites)
    .where(eq(organizationInvites.id, inviteId));
}

export async function resolveWorkspaceForActor(
  userId: string,
  workspaceType?: string | null,
  workspaceId?: string | null,
): Promise<{ type: 'personal' | 'organization'; id: string }> {
  if (workspaceType === 'organization') {
    if (!workspaceId) {
      throw new BillingError(400, 'VALIDATION_ERROR', '缺少企业空间');
    }
    await requireActiveMembership(workspaceId, userId);
    return { type: 'organization', id: workspaceId };
  }
  return { type: 'personal', id: userId };
}
