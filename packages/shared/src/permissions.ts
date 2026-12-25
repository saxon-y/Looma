import {
  ROLE_WEIGHT,
  type EffectiveRole,
  type LinkPermission,
  type MemberRole,
} from './constants.js';
import type { Actor } from './types.js';

export interface DocumentPermissionTarget {
  ownerId: string;
  linkToken: string;
  linkPermission: LinkPermission;
  allowGuest: boolean;
  deletedAt: Date | string | null;
}

export function resolveDocumentRole(
  doc: DocumentPermissionTarget,
  actor: Actor | null,
  memberRole: MemberRole | null,
  shareToken?: string | null,
): EffectiveRole {
  if (doc.deletedAt) {
    return 'none';
  }

  if (actor && doc.ownerId === actor.id) {
    return 'owner';
  }

  let effective: EffectiveRole = 'none';

  if (actor?.type === 'user' && memberRole) {
    if (ROLE_WEIGHT[memberRole] > ROLE_WEIGHT[effective]) {
      effective = memberRole;
    }
  }

  const tokenMatches = Boolean(shareToken && shareToken === doc.linkToken);
  if (tokenMatches && doc.linkPermission !== 'none') {
    const canUseLink = actor?.type === 'user' || doc.allowGuest;

    if (canUseLink) {
      const linkRole: EffectiveRole = doc.linkPermission;
      if (ROLE_WEIGHT[linkRole] > ROLE_WEIGHT[effective]) {
        effective = linkRole;
      }
    }
  }

  return effective;
}

export function hasMinRole(actual: EffectiveRole, required: EffectiveRole): boolean {
  return ROLE_WEIGHT[actual] >= ROLE_WEIGHT[required];
}
