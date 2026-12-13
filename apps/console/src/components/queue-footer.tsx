import { useQuery } from '@tanstack/react-query';
import { useState, type JSX } from 'react';
import type { SystemHealth, SystemHealthCheck } from '@relay/contract';
import { useApi } from '../api/api-context.js';
import { getSystemHealth } from '../api/system-health.js';
import { useLive } from '../app/live.js';
import { queryKeys } from '../hooks/query-keys.js';
import { Badge } from './badge.js';

/** One sample every 30 s, ten kept: the label's five minutes (D-3131). */
export const QUEUE_SAMPLE_MS = 30_000;
const SAMPLES = 10;
const W = 120;
const H = 22;

function detail(check: SystemHealthCheck | undefined, key: string): number | null {
  const value = check?.details[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function find(health: SystemHealth, name: SystemHealthCheck['name']) {
  return health.checks.find((c) => c.name === name);
}

/** The preview's oscilloscope: a step line over a 10% fill, scaled to the window's highest depth. */
function stepPath(samples: readonly number[]): string {
  const top = Math.max(1, ...samples);
  const y = (v: number) => (H - (v / top) * (H - 2)).toFixed(1);
  const step = W / SAMPLES;
  let d = `M0 ${y(samples[0] ?? 0)}`;
  samples.forEach((v, i) => {
    d += `V${y(v)}H${((i + 1) * step).toFixed(1)}`;
  });
  return d;
}

/**
 * The sidebar's queue footer (REQ-375, D-3131): queue depth sampled every 30 s from
 * `GET /ops/health` while the tab is visible and live updates run, the last ten kept here, then
 * the live workers and stale leases. Mounted only for an owner or admin on the production profile;
 * a failed or refused read hides it, with no banner in the chrome.
 */
export function QueueFooter(): JSX.Element | null {
  const { client } = useApi();
  const live = useLive();
  const health = useQuery({
    queryKey: queryKeys.sidebarHealth(),
    queryFn: ({ signal }) => getSystemHealth(client, signal),
    // A hidden tab never polls (TanStack's default); a paused one stops too (WCAG 2.2.2), and a
    // refused or failed read stops for good: single mode's session can't say who is an admin.
    refetchInterval: (query) =>
      query.state.status === 'error' || live === null || live.paused ? false : QUEUE_SAMPLE_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const [samples, setSamples] = useState<{ at: number; depths: number[] }>({ at: 0, depths: [] });
  const data = health.data;
  const depth = data === undefined ? null : detail(find(data, 'queue'), 'due');
  if (data !== undefined && health.dataUpdatedAt !== samples.at) {
    setSamples({
      at: health.dataUpdatedAt,
      depths: [...samples.depths, depth ?? 0].slice(-SAMPLES),
    });
  }
  if (health.isError || data === undefined || depth === null) return null;
  const workersCheck = find(data, 'workers');
  const workers = detail(workersCheck, 'live') ?? 0;
  const stale = detail(find(data, 'leases'), 'expired') ?? 0;
  const path = stepPath(samples.depths.length === 0 ? [depth] : samples.depths);
  return (
    // A named region, so its words sit in a landmark like the rest of the frame.
    <section
      aria-label="Queue and workers"
      data-queue-footer=""
      className="mt-auto hidden gap-2 border-t border-border px-4 py-3 text-xs text-fg-muted md:grid"
    >
      <p className="m-0 label-caps text-fg-subtle">Queue · last 5 min</p>
      <p className="m-0 flex items-center gap-2">
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${String(W)} ${String(H)}`}
          preserveAspectRatio="none"
          className="h-5.5 min-w-0 flex-1"
        >
          <path d={`${path}V${String(H)}H0Z`} className="fill-accent opacity-10" />
          <path
            d={path}
            className="fill-none stroke-accent"
            strokeWidth={1.2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span className="sr-only">Queue depth </span>
        <span data-queue-depth="" className="font-mono">
          {depth}
        </span>
      </p>
      <p className="m-0 flex items-center gap-2">
        <Badge
          tone={workersCheck?.status === 'ok' ? 'ok' : 'warn'}
          look="soft"
          size="none"
          data-workers=""
          className="inline-flex h-4.5 items-center gap-1 px-1.5"
        >
          <span aria-hidden="true" className="size-1.5 rounded-control bg-current" />
          {workers === 1 ? '1 worker' : `${String(workers)} workers`}
        </Badge>
        <span data-stale-leases="">
          {stale === 1 ? '1 stale lease' : `${String(stale)} stale leases`}
        </span>
      </p>
    </section>
  );
}
