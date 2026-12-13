import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useApi } from '../api/api-context.js';
import { probeOperator } from '../api/operator-probe.js';
import { useSessionStamp } from '../app/use-signed-in.js';
import { multiTenancyEnabled, useCachedBootFlags } from './use-profile.js';
import { queryKeys } from './query-keys.js';

/**
 * Whether the shell shows the Operator link (REQ-780, D-2237). Only a signed-in session on a
 * multi-mode install asks, once per session; single mode and token tabs never call the route.
 * The answer is fetched into the cache and read from it with no observer, like the shell's other
 * nav flags, so a cleared cache (sign-out, a refused token) stays empty. With no observer it
 * would be garbage-collected after five minutes and asked again, so it is never collected, and
 * workspace resets leave operator keys alone. Kept apart from the operator pages' hooks so their
 * code stays in the pages' lazy chunk.
 *
 * The answer is also kept in this tab's sessionStorage for the sign-in that got it (D-3253), so a
 * reload doesn't ask again: for everyone but an operator the probe is a 404, which the browser
 * logs as a failed load. A new sign-in asks again.
 */
export function useOperatorNav(signedIn: boolean): boolean {
  const { client } = useApi();
  const queryClient = useQueryClient();
  const boot = useCachedBootFlags();
  const want = signedIn && multiTenancyEnabled(boot);
  const stamp = useSessionStamp();
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  const known = useSyncExternalStore(subscribe, () =>
    queryClient.getQueryData<boolean>(queryKeys.isOperator()),
  );
  useEffect(() => {
    if (!want || known !== undefined) return;
    const kept = stamp === null ? null : keptAnswer(stamp);
    queryClient
      .query({
        queryKey: queryKeys.isOperator(),
        queryFn: async ({ signal }) => {
          if (kept !== null) return kept;
          const answer = await probeOperator(client, signal);
          if (stamp !== null) keepAnswer(stamp, answer);
          return answer;
        },
        staleTime: Infinity,
        gcTime: Infinity,
        retry: false,
      })
      .catch(() => undefined);
  }, [want, known, stamp, queryClient, client]);
  return want && known === true;
}

const KEPT = 'relay.operator-probe';

/** The answer this tab got for this sign-in, or null if it hasn't asked (or storage is off). */
function keptAnswer(stamp: string): boolean | null {
  try {
    const raw = window.sessionStorage.getItem(KEPT);
    if (raw === null) return null;
    const [who, answer] = raw.split(' ');
    return who === stamp && (answer === 'yes' || answer === 'no') ? answer === 'yes' : null;
  } catch {
    return null;
  }
}

/** One entry, replaced by the next sign-in's, so nothing piles up. */
function keepAnswer(stamp: string, operator: boolean): void {
  try {
    window.sessionStorage.setItem(KEPT, `${stamp} ${operator ? 'yes' : 'no'}`);
  } catch {
    // Storage full or blocked: the next load asks again, as before.
  }
}
