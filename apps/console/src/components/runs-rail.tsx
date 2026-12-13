import { Dialog } from '@base-ui/react/dialog';
import type { JSX, ReactNode } from 'react';
import {
  isFiltered,
  RUN_STATUS_FILTERS,
  RUN_TRIGGER_FILTERS,
  TIME_RANGES,
  type RunFilter,
} from '../app/run-filter.js';
import { statusLabel } from '../copy/copy.js';
import type { SavedView } from '../hooks/use-saved-views.js';
import { Button, buttonClass } from './button.js';
import { DIALOG_BACKDROP, SHEET_POPUP } from './dialog-frame.js';
import { FacetGroup } from './facet-group.js';
import { SavedViews } from './saved-views.js';
import { STATUS_SWATCH } from './status-chip.js';

/** The rail's facets, its counts line and the saved views, as the app preview's Runs rail. */
export function RunsFacets(props: {
  filter: RunFilter;
  onChange: (filter: RunFilter) => void;
  production: boolean;
  byStatus: Partial<Record<string, number>> | undefined;
  byTrigger: Partial<Record<string, number>> | undefined;
  countsError: boolean;
  /** The filters as a URL query, for Saved views. */
  query: string;
  views: {
    views: readonly SavedView[];
    save: (view: SavedView) => void;
    remove: (name: string) => void;
    move: (name: string, index: number) => void;
  };
}): JSX.Element {
  const { filter, onChange, byStatus, byTrigger } = props;
  return (
    <>
      <FacetGroup
        layout="side"
        legend="Status"
        anyLabel="Any status"
        // The words the table's chips use (REQ-307), each with its chip's colour square.
        options={RUN_STATUS_FILTERS.map((s) => ({
          value: s,
          label: statusLabel(s),
          count: byStatus?.[s],
          swatch: STATUS_SWATCH[s],
        }))}
        selected={filter.status}
        onChange={(status) => {
          onChange({ ...filter, status });
        }}
      />
      <FacetGroup
        layout="side"
        legend="Trigger"
        single
        anyLabel="Any"
        options={RUN_TRIGGER_FILTERS.map((t) => ({ value: t, label: t, count: byTrigger?.[t] }))}
        selected={filter.trigger === null ? [] : [filter.trigger]}
        onChange={([trigger]) => {
          onChange({ ...filter, trigger: trigger ?? null });
        }}
      />
      {props.production && (
        <FacetGroup
          layout="side"
          legend="Retries"
          options={[{ value: 'retrying', label: 'Has a step retrying' }]}
          selected={filter.retrying ? ['retrying'] : []}
          onChange={(picked) => {
            onChange({ ...filter, retrying: picked.includes('retrying') });
          }}
        />
      )}
      {filter.range === null ? (
        // Counts need a range; one press picks the last day instead of a hint alone.
        <p className="m-0 grid justify-items-start gap-1 text-xs text-fg-muted @5xl:px-2">
          Counts need a time range.
          <Button
            variant="ghost"
            className="-ml-2 px-2 text-xs"
            onClick={() => {
              onChange({ ...filter, range: '24h' });
            }}
          >
            Count the last 24 hours
          </Button>
        </p>
      ) : (
        <p className="m-0 text-xs text-fg-muted @5xl:px-2">
          {filter.workflowId !== null
            ? 'Counts cover every workflow, so they are left out here.'
            : props.countsError
              ? 'Counts are unavailable right now.'
              : `Counts: every run created in the ${TIME_RANGES[filter.range].label.toLowerCase()}. Scheduled runs have no count yet.`}
        </p>
      )}
      <SavedViews
        views={props.views.views}
        current={isFiltered(filter) ? props.query : ''}
        hrefOf={(query) => `#/runs${query}`}
        onSave={props.views.save}
        onRemove={props.views.remove}
        onMove={props.views.move}
      />
    </>
  );
}

/**
 * On a phone the facets open in a sheet from a Filters button that counts what is on (RL6,
 * D-3202), as the preview's phone layout takes the rail out of the page.
 */
export function FiltersSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  on: number;
  children: ReactNode;
}): JSX.Element {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Trigger className={buttonClass('secondary', 'justify-self-start @2xl:hidden')}>
        <span>Filters</span>
        {props.on > 0 && (
          <span className="font-mono text-xs text-fg-muted tabular-nums">
            <span className="sr-only">,</span> {`${String(props.on)} on`}
          </span>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={DIALOG_BACKDROP} />
        <Dialog.Popup className={SHEET_POPUP}>
          <Dialog.Title className="m-0 text-base">Filters</Dialog.Title>
          <div className="@container grid content-start gap-4">{props.children}</div>
          <Dialog.Close className={buttonClass('primary', 'justify-self-start')}>
            Show runs
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
