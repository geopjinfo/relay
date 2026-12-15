import type { WorkspaceRole } from '@relay/contract';
import type { OrgRepository, OrgRoleColumn } from '@relay/db';
import {
  ACCOUNT_TOTP_MESSAGE,
  TOTP_ENROLMENT_MESSAGE,
  type SessionVerifier,
} from '../lib/session-token.js';
import type { OrgUser } from './org-service.js';
import { fail, ok, type Result } from './result.js';

/**
 * Refuses an org route to a session that must set up two-step first, with the workspace routes'
 * answer (REQ-725, D-3421). `ok` lets the route itself decide, including a non-member's 404.
 */
export type OrgTwoStepGate = (user: OrgUser, orgSlug: string) => Promise<Result<null>>;

// The enrolment rule takes a workspace role: the org's owner and admins keep the admins' rule,
// a plain member only the shared-org one.
const AS_WORKSPACE_ROLE: Readonly<Record<OrgRoleColumn, WorkspaceRole>> = {
  owner: 'owner',
  admin: 'admin',
  member: 'viewer',
};

export function createOrgTwoStepGate(deps: {
  readonly orgs: Pick<OrgRepository, 'orgBySlug'>;
  readonly requiresTotpEnrolment: NonNullable<SessionVerifier['requiresTotpEnrolment']>;
}): OrgTwoStepGate {
  return async (user, orgSlug) => {
    const org = await deps.orgs.orgBySlug(user.id, orgSlug);
    if (org === null) return ok(null);
    const enrol = await deps.requiresTotpEnrolment(user.id, AS_WORKSPACE_ROLE[org.role]);
    if (enrol === false) return ok(null);
    return enrol === 'shared_org'
      ? fail('totp_enrolment_required', ACCOUNT_TOTP_MESSAGE)
      : fail('forbidden', TOTP_ENROLMENT_MESSAGE);
  };
}
