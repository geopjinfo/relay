import type { JSX } from 'react';

/** The preview's envelope above "Check your inbox"; its flap draws in once (cut by Reduced motion). */
export function Envelope(): JSX.Element {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" aria-hidden="true" className="auth-envelope">
      <rect
        x="1"
        y="1"
        width="70"
        height="54"
        rx="2"
        className="fill-surface stroke-border-strong"
      />
      <path
        className="auth-flap stroke-accent"
        pathLength={1}
        d="M1 2L36 30L71 2"
        fill="none"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The preview's big check above a finished step, drawn in once. */
export function BigCheck(): JSX.Element {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="30"
        className="fill-status-succeeded-bg stroke-status-succeeded-dot"
        strokeWidth="2"
      />
      <path
        className="auth-flap stroke-status-succeeded-dot"
        pathLength={1}
        d="M19 33l9 9 17-19"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
