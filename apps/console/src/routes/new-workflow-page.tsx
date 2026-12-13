import type { JSX, ReactNode } from 'react';
import { hrefFor } from '../app/router.js';
import { Badge } from '../components/badge.js';
import { LINK_CARD } from '../components/card.js';
import { ErrorBanner } from '../components/error-banner.js';
import { ChevronRight, ICON, Plug, Sparkles, Plus, UserCheck } from '../components/icons.js';
import { Loading } from '../components/loading.js';
import { PageHeader } from '../components/page-header.js';
import { Panel } from '../components/panel.js';
import { nlCompilerEnabled, templatesEnabled, useBootFlagsQuery } from '../hooks/use-profile.js';
import { integrationStatus } from '../app/integrations.js';
import { DescribeForm } from './describe-start-page.js';
import { useStartBlank } from './use-new-workflow.js';

const OPENAPI_IMPORT = { flags: ['RELAY_OPENAPI_IMPORT'] } as const;
const CARD = LINK_CARD;
const LIVE = 'hover:bg-hover focus-visible:bg-hover';

/**
 * `#/new` (REQ-519, D-3216): the app preview's "How do you want to start?". Describe it in
 * English on the left; a template, a blank workflow or an imported API on the right.
 */
export function NewWorkflowPage(): JSX.Element {
  const flags = useBootFlagsQuery();
  return (
    <section aria-labelledby="new-workflow-title" className="grid content-start">
      <PageHeader titleId="new-workflow-title" eyebrow="Build" title="How do you want to start?" />
      {flags.isPending ? (
        <Loading />
      ) : flags.isError ? (
        <ErrorBanner error={flags.error} onRetry={() => void flags.refetch()} />
      ) : (
        <div className="grid items-stretch gap-4 md:grid-cols-2">
          <DescribeIt on={nlCompilerEnabled(flags.data)} templates={templatesEnabled(flags.data)} />
          <div className="grid content-start gap-3">
            <FromTemplate on={templatesEnabled(flags.data)} />
            <Blank />
            <FromOpenApi on={integrationStatus(OPENAPI_IMPORT, flags.data).state === 'ready'} />
          </div>
        </div>
      )}
    </section>
  );
}

function Tile(props: { hue: string; children: ReactNode }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`row-span-2 grid size-7 place-items-center rounded-control ${props.hue}`}
    >
      {props.children}
    </span>
  );
}

function Chevron(): JSX.Element {
  return <ChevronRight {...ICON} size={16} className="row-span-2 text-fg-muted" />;
}

/** A turned-off option keeps its frame and says so, with Features one click away (D-2350). */
function Off(props: { children: ReactNode }): JSX.Element {
  return (
    <span className="col-start-2 text-fg-muted">
      {props.children}{' '}
      <a href={hrefFor({ name: 'settings', page: 'features' })}>See every feature</a>
    </span>
  );
}

function DescribeIt(props: { on: boolean; templates: boolean }): JSX.Element {
  return (
    <Panel
      titleId="new-describe"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles {...ICON} />
          Describe it in English
        </span>
      }
      actions={
        <Badge tone="info" look="soft">
          drafts only
        </Badge>
      }
    >
      {props.on ? (
        <DescribeForm templates={props.templates} action="Draft the steps" />
      ) : (
        <p className="m-0 text-sm text-fg-muted">
          Drafting from a description is off here. It needs the production profile with
          NL_COMPILER_ENABLED on.{' '}
          <a href={hrefFor({ name: 'settings', page: 'features' })}>See every feature</a>
        </p>
      )}
    </Panel>
  );
}

function FromTemplate(props: { on: boolean }): JSX.Element {
  const body = (
    <>
      <Tile hue="text-cat-approval-fg bg-cat-approval-bg">
        <UserCheck {...ICON} size={16} />
      </Tile>
      <span className="font-medium">Start from a template</span>
      {props.on ? (
        <>
          <Chevron />
          <span className="col-start-2 text-fg-muted">
            Tested flows: refunds, triage, incident rollback and more.
          </span>
        </>
      ) : (
        <Off>Templates are off. They need RELAY_TEMPLATES on.</Off>
      )}
    </>
  );
  return props.on ? (
    <a href={hrefFor({ name: 'templates' })} className={`${CARD} ${LIVE}`}>
      {body}
    </a>
  ) : (
    <div className={CARD}>{body}</div>
  );
}

function Blank(): JSX.Element {
  const create = useStartBlank();
  return (
    <div className="grid gap-1">
      {/* Never disabled: a button disabled under focus drops focus to the page. */}
      <button
        type="button"
        aria-disabled={create.pending}
        className={`${CARD} ${LIVE} cursor-pointer`}
        onClick={create.start}
      >
        <Tile hue="text-cat-code-fg bg-cat-code-bg">
          <Plus {...ICON} size={16} />
        </Tile>
        <span className="font-medium">Blank workflow</span>
        <Chevron />
        <span className="col-start-2 text-fg-muted">
          {create.pending ? 'Starting…' : 'Pick a trigger and add steps yourself.'}
        </span>
      </button>
      <p role="status" className="m-0 text-sm">
        {create.pending && 'Creating the workflow.'}
      </p>
      {create.error !== null && <ErrorBanner error={create.error} />}
    </div>
  );
}

function FromOpenApi(props: { on: boolean }): JSX.Element {
  const body = (
    <>
      <Tile hue="text-cat-app-fg bg-cat-app-bg">
        <Plug {...ICON} size={16} />
      </Tile>
      <span className="font-medium">Import an OpenAPI spec</span>
      {props.on ? (
        <>
          <Chevron />
          <span className="col-start-2 text-fg-muted">
            Turn any API into steps you can call. Imported specs are on Integrations.
          </span>
        </>
      ) : (
        <Off>OpenAPI import is off. It needs RELAY_OPENAPI_IMPORT on.</Off>
      )}
    </>
  );
  return props.on ? (
    <a href={hrefFor({ name: 'integrations' })} className={`${CARD} ${LIVE}`}>
      {body}
    </a>
  ) : (
    <div className={CARD}>{body}</div>
  );
}
