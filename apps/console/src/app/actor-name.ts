import { memberName } from './spend-anomaly.js';

export type ActorType = 'user' | 'api_key' | 'demo_token' | 'system';

/**
 * Who made a change, for a reader (REQ-444): a person as `memberName` gives them, an API key by
 * its id, which isn't secret, and the demo token or Relay itself by name. Never a raw user id.
 */
export function actorName(
  id: string | null,
  type: ActorType | null,
  me: string | null,
  roster: ReadonlyMap<string, string>,
): string {
  // The settings row stores only the id; its prefix says what kind it is.
  const kind =
    type ?? (id?.startsWith('usr_') ? 'user' : id?.startsWith('key_') ? 'api_key' : null);
  if (kind === 'demo_token') return 'the demo token';
  if (kind === 'system') return 'Relay';
  if (id === null) return '—';
  if (kind === 'api_key') return `API key ${id}`;
  return memberName(id, me, roster);
}
