import type { JSX } from 'react';
import { ApiError } from '../api/api-fetch.js';
import { Button } from './button.js';

const PANEL = 'my-2 rounded-control border border-danger-solid';
// The app preview's danger callout (D-3197): a hairline box with a 2 px rule on the leading
// edge and a tint, for a panel that frames its own content.
const CALLOUT =
  'm-3 grid gap-1 rounded-control border border-border border-l-2 border-l-danger-solid bg-danger-subtle px-3.5 py-3 text-sm';

/** The guided set-up, coming back to this page once two-step is on. */
function guideHref(): string {
  const here = window.location.hash.replace(/^#/, '');
  return here.startsWith('/') && !here.startsWith('/two-step')
    ? `#/two-step?${new URLSearchParams({ from: here }).toString()}`
    : '#/two-step';
}

/**
 * The 403 for an account that must turn on TOTP before using a shared org (REQ-725): the user
 * can fix it in the guided set-up (REQ-799), so the banner links there.
 */
export function needsAccountTotp(error: unknown): boolean {
  return (
    error instanceof ApiError && error.status === 403 && error.code === 'totp_enrolment_required'
  );
}

/**
 * Shows the contract message and code plus the request id to find the api log line (REQ-037,
 * REQ-050). With `onRetry` it also offers "Try again" (REQ-242).
 */
export function ErrorBanner(props: {
  error: unknown;
  onRetry?: () => void;
  look?: 'banner' | 'callout';
}): JSX.Element {
  const { error } = props;
  const frame = props.look === 'callout' ? CALLOUT : PANEL;
  const retry =
    props.onRetry === undefined ? null : (
      <Button variant="secondary" className="mt-2" onClick={props.onRetry}>
        Try again
      </Button>
    );
  if (!(error instanceof ApiError)) {
    return (
      <div role="alert" className={frame}>
        <p>
          This part of the page couldn't load: the console hit an error it didn't expect.
          {props.onRetry === undefined && ' Reload the page to try again.'}
        </p>
        {retry}
      </div>
    );
  }
  return (
    <div role="alert" className={frame}>
      <p>{error.message}</p>
      {needsAccountTotp(error) && (
        <p>
          <a href={guideHref()}>Set up two-step sign-in</a> to keep working here.
        </p>
      )}
      <p>
        {error.code !== null && (
          <>
            Code <code>{error.code}</code>
            {error.status !== null && <> (HTTP {error.status})</>}.{' '}
          </>
        )}
        {error.code === null && error.status !== null && <>HTTP {error.status}. </>}
        Request id <code>{error.requestId}</code>
      </p>
      {retry}
    </div>
  );
}
