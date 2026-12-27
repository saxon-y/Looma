import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import {
  QUOTA_METRICS,
  QUOTA_PERIOD_LIFETIME,
  type BillingContextDTO,
  type BillingSubjectType,
  type PersonalPlan,
  type PlanStatus,
  type QuotaBalanceDTO,
  type QuotaMetric,
  type WorkspaceRef,
} from '@looma/shared';
import { getDb } from '../db/index.js';
import {
  quotaAccounts,
  quotaLedger,
  users,
  type UserRow,
} from '../db/schema.js';

export class BillingError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function personalWorkspace(userId: string): WorkspaceRef {
  return { type: 'personal', id: userId };
}

export function organizationWorkspace(orgId: string): WorkspaceRef {
  return { type: 'organization', id: orgId };
}

export function billingSubjectForWorkspace(
  actorUserId: string,
  workspace: WorkspaceRef,
): { subjectType: BillingSubjectType; subjectId: string } {
  if (workspace.type === 'organization') {
    return { subjectType: 'organization', subjectId: workspace.id };
  }
  return { subjectType: 'user', subjectId: actorUserId };
}

function asPersonalPlan(value: string | null | undefined): PersonalPlan {
  return value === 'pro' ? 'pro' : 'free';
}

function asPlanStatus(value: string | null | undefined): PlanStatus {
  if (value === 'past_due' || value === 'canceled') return value;
  return 'active';
}

export async function ensureQuotaAccounts(
  subjectType: BillingSubjectType,
  subjectId: string,
): Promise<void> {
  const db = getDb();
  for (const metric of QUOTA_METRICS) {
    const existing = await db.query.quotaAccounts.findFirst({
      where: and(
        eq(quotaAccounts.subjectType, subjectType),
        eq(quotaAccounts.subjectId, subjectId),
        eq(quotaAccounts.metric, metric),
        eq(quotaAccounts.periodKey, QUOTA_PERIOD_LIFETIME),
      ),
    });
    if (existing) continue;
    try {
      await db.insert(quotaAccounts).values({
        id: randomUUID(),
        subjectType,
        subjectId,
        metric,
        used: 0,
        limitValue: null,
        periodKey: QUOTA_PERIOD_LIFETIME,
      });
    } catch {
      // Concurrent first-use inserts are ignored; the unique key keeps one row.
    }
  }
}

export async function listQuotaBalances(
  subjectType: BillingSubjectType,
  subjectId: string,
): Promise<QuotaBalanceDTO[]> {
  await ensureQuotaAccounts(subjectType, subjectId);
  const db = getDb();
  const rows = await db
    .select()
    .from(quotaAccounts)
    .where(
      and(
        eq(quotaAccounts.subjectType, subjectType),
        eq(quotaAccounts.subjectId, subjectId),
        eq(quotaAccounts.periodKey, QUOTA_PERIOD_LIFETIME),
      ),
    );
  const byMetric = new Map(rows.map((row) => [row.metric, row]));
  return QUOTA_METRICS.map((metric) => {
    const row = byMetric.get(metric);
    return {
      metric,
      used: row?.used ?? 0,
      limit: row?.limitValue ?? null,
    };
  });
}

export async function getBillingContext(user: UserRow): Promise<BillingContextDTO> {
  return {
    personalPlan: asPersonalPlan(user.personalPlan),
    personalPlanStatus: asPlanStatus(user.personalPlanStatus),
    personalPlanPeriodEnd: user.personalPlanPeriodEnd
      ? user.personalPlanPeriodEnd.toISOString()
      : null,
    quotas: await listQuotaBalances('user', user.id),
  };
}

export async function assertQuotaAvailable(
  subjectType: BillingSubjectType,
  subjectId: string,
  metric: QuotaMetric,
  amount = 1,
): Promise<void> {
  await ensureQuotaAccounts(subjectType, subjectId);
  const db = getDb();
  const row = await db.query.quotaAccounts.findFirst({
    where: and(
      eq(quotaAccounts.subjectType, subjectType),
      eq(quotaAccounts.subjectId, subjectId),
      eq(quotaAccounts.metric, metric),
      eq(quotaAccounts.periodKey, QUOTA_PERIOD_LIFETIME),
    ),
  });
  if (!row || row.limitValue == null) return;
  if (row.used + amount > row.limitValue) {
    throw new BillingError(402, 'QUOTA_EXHAUSTED', '当前空间配额已用尽');
  }
}

export async function recordQuotaUsage(input: {
  actorUserId: string;
  workspace: WorkspaceRef;
  metric: QuotaMetric;
  amount?: number;
  refType?: string;
  refId?: string;
}): Promise<void> {
  const amount = input.amount ?? 1;
  const subject = billingSubjectForWorkspace(input.actorUserId, input.workspace);
  await ensureQuotaAccounts(subject.subjectType, subject.subjectId);
  const db = getDb();
  await db
    .update(quotaAccounts)
    .set({
      used: sql`${quotaAccounts.used} + ${amount}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(quotaAccounts.subjectType, subject.subjectType),
        eq(quotaAccounts.subjectId, subject.subjectId),
        eq(quotaAccounts.metric, input.metric),
        eq(quotaAccounts.periodKey, QUOTA_PERIOD_LIFETIME),
      ),
    );
  await db.insert(quotaLedger).values({
    id: randomUUID(),
    subjectType: subject.subjectType,
    subjectId: subject.subjectId,
    actorUserId: input.actorUserId,
    workspaceType: input.workspace.type,
    workspaceId: input.workspace.id,
    metric: input.metric,
    amount,
    refType: input.refType ?? null,
    refId: input.refId ?? null,
  });
}

export async function loadUserRow(userId: string): Promise<UserRow | null> {
  const db = getDb();
  return (
    (await db.query.users.findFirst({
      where: eq(users.id, userId),
    })) ?? null
  );
}

export async function recordAiGenerationUsage(input: {
  actorUserId: string;
  actorType: 'user' | 'guest';
  workspace: WorkspaceRef;
  refId?: string;
}): Promise<void> {
  if (input.actorType !== 'user') return;
  const subject = billingSubjectForWorkspace(input.actorUserId, input.workspace);
  await assertQuotaAvailable(
    subject.subjectType,
    subject.subjectId,
    'ai_generations',
  );
  await recordQuotaUsage({
    actorUserId: input.actorUserId,
    workspace: input.workspace,
    metric: 'ai_generations',
    refType: 'ai_generation',
    refId: input.refId,
  });
}
