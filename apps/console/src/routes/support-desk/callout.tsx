import type { JSX, ReactNode } from 'react';
import {
  CircleCheck,
  ICON,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from '../../components/icons.js';

type Tone = 'ok' | 'warning' | 'danger';

// The run page's callout look (D-2162): a tinted box with a 2 px rule on the leading edge.
const TONE: Readonly<Record<Tone, string>> = {
  ok: 'border-l-success-solid bg-success-subtle',
  warning: 'border-l-warning-solid bg-warning-subtle',
  danger: 'border-l-danger-solid bg-danger-subtle',
};
const ICON_TONE: Readonly<Record<Tone, string>> = {
  ok: 'text-success-text',
  warning: 'text-warning-text',
  danger: 'text-danger-text',
};
const ICONS: Readonly<Record<Tone, LucideIcon>> = {
  ok: CircleCheck,
  warning: TriangleAlert,
  danger: TriangleAlert,
};

/** A one-line verdict on the desk: a draft check or the injection result. */
export function DeskCallout(props: {
  label: string;
  tone: Tone;
  shield?: boolean;
  children: ReactNode;
}): JSX.Element {
  const Icon = props.shield === true ? ShieldCheck : ICONS[props.tone];
  return (
    <div
      role="note"
      aria-label={props.label}
      className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-control border border-border border-l-2 px-3.5 py-3 text-sm ${TONE[props.tone]}`}
    >
      <Icon {...ICON} size={16} className={`mt-0.5 ${ICON_TONE[props.tone]}`} />
      <div className="grid min-w-0 gap-1.5">{props.children}</div>
    </div>
  );
}
