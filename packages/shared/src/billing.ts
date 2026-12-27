export type PersonalPlan = 'free' | 'pro';
export type OrganizationPlan = 'enterprise';
export type PlanId = PersonalPlan | OrganizationPlan;
export type PlanStatus = 'active' | 'past_due' | 'canceled';
export type BillingSubjectType = 'user' | 'organization';
export type WorkspaceType = 'personal' | 'organization';
export type OrganizationRole = 'owner' | 'admin' | 'member';
export type OrganizationMemberStatus = 'invited' | 'active' | 'removed';
export type OrganizationStatus = 'active' | 'suspended';
export type QuotaMetric = 'documents' | 'ai_generations';

export const PERSONAL_PLANS: PersonalPlan[] = ['free', 'pro'];
export const ORGANIZATION_ROLES: OrganizationRole[] = ['owner', 'admin', 'member'];
export const QUOTA_METRICS: QuotaMetric[] = ['documents', 'ai_generations'];
export const QUOTA_PERIOD_LIFETIME = 'lifetime';

export interface WorkspaceRef {
  type: WorkspaceType;
  id: string;
}

export interface QuotaBalanceDTO {
  metric: QuotaMetric;
  used: number;
  limit: number | null;
}

export interface BillingContextDTO {
  personalPlan: PersonalPlan;
  personalPlanStatus: PlanStatus;
  personalPlanPeriodEnd: string | null;
  quotas: QuotaBalanceDTO[];
}

export interface WorkspaceSummaryDTO {
  type: WorkspaceType;
  id: string;
  name: string;
  plan: PlanId;
  role: OrganizationRole | 'owner';
  organizationId: string | null;
}

export interface OrganizationSummaryDTO {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  status: OrganizationStatus;
  role: OrganizationRole;
  plan: OrganizationPlan;
  planStatus: PlanStatus;
  seatLimit: number | null;
  seatUsed: number;
  createdAt: string;
}

export interface OrganizationMemberDTO {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: OrganizationRole;
  status: OrganizationMemberStatus;
  createdAt: string;
}

export interface OrganizationInviteDTO {
  id: string;
  orgId: string;
  email: string;
  role: Exclude<OrganizationRole, 'owner'>;
  token: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface OrganizationDetailDTO extends OrganizationSummaryDTO {
  members: OrganizationMemberDTO[];
  invites: OrganizationInviteDTO[];
  quotas: QuotaBalanceDTO[];
}

export function isOrganizationAdmin(role: OrganizationRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}
