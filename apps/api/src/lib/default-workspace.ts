import type { MyOrg, MyWorkspace } from '@relay/db';

/**
 * The workspace a multi-mode session acts in when its request names none (REQ-718): the last
 * used one while it is active, else the first active one with the last used org first, as the
 * switcher lists them, so the api and the console's menu agree on where a fresh tab is.
 */
export function defaultWorkspaceIn(orgs: readonly MyOrg[]): MyWorkspace | null {
  const lead = orgs.filter((o) => o.workspaces.some((w) => w.lastUsed));
  const ordered = [...lead, ...orgs.filter((o) => !lead.includes(o))];
  const live = ordered.flatMap((o) => o.workspaces.filter((w) => !w.archived));
  return live.find((w) => w.lastUsed) ?? live[0] ?? null;
}

export function defaultWorkspaceOf(orgs: readonly MyOrg[]): string | null {
  return defaultWorkspaceIn(orgs)?.workspaceId ?? null;
}
