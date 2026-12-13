import type { WorkspaceRole } from '@relay/contract';
import { useEffect, useRef, type JSX } from 'react';
import { useSignedIn, useWorkspaceRole } from '../app/use-signed-in.js';
import { HINTS } from '../copy/copy.js';
import { dismissHint, hintDismissedNow, useHintDismissed, type HintScreen } from '../help/hints.js';
import { Button } from './button.js';

/**
 * A screen's one tip (REQ-367): a note under the heading, never a popup or a tour. "Got it"
 * hides it for good and hands focus to the heading (tabIndex -1), which the caller passes in.
 */
export function ContextualHint(props: {
  screen: HintScreen;
  heading: () => HTMLElement | null;
  /** Roles the tip doesn't apply to, such as a viewer for a tip about editing. */
  hiddenFor?: readonly WorkspaceRole[];
  /** `callout`: the app preview's accent callout with a quiet dismiss (D-3200). */
  look?: 'note' | 'callout';
}): JSX.Element | null {
  const signedIn = useSignedIn();
  const role = useWorkspaceRole();
  const dismissed = useHintDismissed(props.screen);
  const note = useRef<HTMLDivElement>(null);
  const heading = useRef(props.heading);
  useEffect(() => {
    heading.current = props.heading;
  });
  const { screen } = props;
  // Another tab's dismissal removes the note on the next render; the storage event runs first,
  // while the note is still here, so focus inside it goes to the heading instead of the body.
  useEffect(() => {
    const onStorage = (): void => {
      if (!hintDismissedNow(screen)) return;
      if (note.current?.contains(document.activeElement) === true) heading.current()?.focus();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, [screen]);
  if (!signedIn || dismissed) return null;
  if (role !== null && props.hiddenFor?.includes(role) === true) return null;
  const callout = props.look === 'callout';
  // nopan and nodrag: on a canvas (D-3211) a press on the callout never pans it or drags a card.
  return (
    <div
      ref={note}
      role="note"
      aria-label="Tip"
      data-callout={callout ? 'accent' : undefined}
      className={`flex flex-wrap items-center gap-2 rounded-control border border-border text-sm ${callout ? 'nopan nodrag mb-4 border-l-2 border-l-accent bg-accent-subtle px-3.5 py-2.5' : 'bg-subtle px-3 py-2'}`}
    >
      <p className="m-0 min-w-0 flex-1">
        <span className="font-medium">Tip: </span>
        {HINTS[props.screen]}
      </p>
      <Button
        variant={callout ? 'ghost' : 'secondary'}
        onClick={() => {
          // Focus moves before the note goes, so it never falls back to the page body.
          // Each screen's heading carries tabIndex -1 for this.
          props.heading()?.focus();
          dismissHint(props.screen);
        }}
      >
        Got it
      </Button>
    </div>
  );
}
