import type { JSX, ReactNode } from 'react';
import { ICON, type LucideIcon } from './icons.js';
import { PANEL_ROW } from './panel.js';

/** The row's icon tile, tinted by what it is about, as the preview's Needs attention draws it. */
export type AttentionTone = 'waiting' | 'failed' | 'accent';

// Literal classes, so Tailwind finds them.
const TONE: Readonly<Record<AttentionTone, string>> = {
  waiting: 'bg-status-waiting-approval-bg text-status-waiting-approval-fg',
  failed: 'bg-status-failed-bg text-status-failed-fg',
  accent: 'bg-info-subtle text-info-text',
};

/**
 * One Needs attention row, as in the app preview (D-3197): a tinted icon tile, the title over a
 * muted line, and a chip at the far end. The title's link covers the whole row; an `action`
 * (Acknowledge) sits above that cover so it stays its own target. The icon repeats the chip, so
 * it is hidden from screen readers.
 */
export function AttentionRow(props: {
  tone: AttentionTone;
  icon: LucideIcon;
  href: string;
  title: ReactNode;
  sub: ReactNode;
  chip: ReactNode;
  action?: ReactNode;
}): JSX.Element {
  const Icon = props.icon;
  return (
    <li
      data-row=""
      className={`relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 ${PANEL_ROW}`}
    >
      <span
        aria-hidden="true"
        className={`row-span-2 grid size-7 place-items-center rounded-control ${TONE[props.tone]}`}
      >
        <Icon {...ICON} size={16} />
      </span>
      <a
        href={props.href}
        className="min-w-0 font-medium text-fg no-underline after:absolute after:inset-0 after:content-[''] hover:underline"
      >
        {props.title}
      </a>
      <span className="row-span-2 flex items-center gap-1 justify-self-end">
        {props.chip}
        {props.action !== undefined && <span className="relative">{props.action}</span>}
      </span>
      {/* Positioned so it clips its own screen-reader text; clicks fall through to the row link. */}
      <span className="pointer-events-none relative col-start-2 min-w-0 truncate text-xs text-fg-subtle">
        {props.sub}
      </span>
    </li>
  );
}
