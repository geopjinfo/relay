import { useId, type JSX } from 'react';
import { CARD } from '../../components/card.js';

/** What a visitor can try before joining (REQ-797): the job each workflow does, not how it is built. */
const SCENARIOS: readonly { readonly title: string; readonly body: string }[] = [
  {
    title: 'Refund a customer once',
    body: 'The AI reads the request and checks it against the refund policy. A manager approves anything over the limit, and the refund goes out once, even if a worker dies mid-call.',
  },
  {
    title: 'Triage tickets without being talked into a refund',
    body: 'The AI can only pick from the categories the workflow allows. Unclear tickets go to a person, and a message that tries to give the AI orders still stops at the approval.',
  },
  {
    title: 'Roll back a bad deploy',
    body: 'An alert comes in, the AI decides whether the last deploy caused it, and the on-call engineer approves the revert before anything changes.',
  },
  {
    title: 'Break it on purpose',
    body: 'Take the email service down mid-run, then recover the failed run. Steps that already went through are kept, not sent again.',
  },
];

export function TryScenarios(): JSX.Element {
  const labelId = useId();
  return (
    <section aria-labelledby={labelId} className="grid gap-2">
      <p id={labelId} className="label-caps m-0 text-fg-muted">
        What you can try
      </p>
      <ul aria-labelledby={labelId} className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {SCENARIOS.map((s) => (
          <li key={s.title} className={`grid content-start gap-1 ${CARD}`}>
            <h2 className="m-0 text-sm font-semibold">{s.title}</h2>
            <p className="m-0 text-sm text-fg-muted">{s.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
