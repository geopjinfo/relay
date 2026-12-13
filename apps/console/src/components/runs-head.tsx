import { useState, type JSX } from 'react';
import { runFilterSearch, type RunFilter, type TimeRange } from '../app/run-filter.js';
import { stringifySearch } from '../app/search.js';
import type { SavedView } from '../hooks/use-saved-views.js';
import { Button, buttonClass } from './button.js';
import { FIELD_INPUT } from './field.js';
import { FormDialog } from './form-dialog.js';
import { Funnel, ICON, TriangleAlert } from './icons.js';

/** The preview's range switch: the three windows people pick most, the rest stay under Created. */
const SEGMENTS = ['1h', '24h', '7d'] as const satisfies readonly TimeRange[];

/** The window as the preview's segmented `1h / 24h / 7d` in the page head (D-3200). */
export function RangeSegments(props: {
  range: TimeRange | null;
  onRange: (range: TimeRange) => void;
}): JSX.Element {
  return (
    <div
      role="group"
      aria-label="Range"
      className="inline-flex shrink-0 overflow-hidden rounded-control border border-border-strong"
    >
      {SEGMENTS.map((key, i) => {
        const on = props.range === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            className={`h-7.5 border-0 px-2.5 font-mono text-xs ${i > 0 ? 'border-l border-border' : ''} ${
              on ? 'bg-primary text-on-primary' : 'bg-transparent text-fg-muted hover:bg-hover'
            }`}
            onClick={() => {
              if (!on) props.onRange(key);
            }}
          >
            {key}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The preview's "Save view" in the page head: names the current filters as a saved view. Off
 * until something is filtered, since an unfiltered list is the page itself.
 */
export function SaveViewButton(props: {
  query: string;
  onSave: (view: SavedView) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const empty = props.query === '';
  return (
    <>
      <Button
        variant="secondary"
        className="gap-1.5"
        // Focusable while off, so keyboard and screen reader users hear why.
        aria-disabled={empty}
        aria-describedby={empty ? 'save-view-off' : undefined}
        onClick={() => {
          if (empty) return;
          setName('');
          setOpen(true);
        }}
      >
        <Funnel {...ICON} />
        Save view
      </Button>
      {empty && (
        <span id="save-view-off" className="visually-hidden">
          Filter the list first.
        </span>
      )}
      <FormDialog
        open={open}
        title="Save this view"
        description="The filters are kept as a link under Saved views, in this browser."
        submit="Save view"
        submitDisabled={name.trim() === ''}
        submitHint="Name the view first."
        returnFocus
        onCancel={() => {
          setOpen(false);
        }}
        onSubmit={() => {
          if (name.trim() === '') return;
          props.onSave({ name: name.trim(), query: props.query });
          setOpen(false);
        }}
      >
        <label className="grid gap-1 text-sm">
          View name
          <input
            className={FIELD_INPUT}
            value={name}
            maxLength={40}
            onChange={(e) => {
              setName(e.currentTarget.value);
            }}
          />
        </label>
      </FormDialog>
    </>
  );
}

/** A quick view above the list: each sets the status and slow filters (D-2360). */
export interface RunPreset {
  key: string;
  label: string;
  status: readonly RunFilter['status'][number][];
  slow: boolean;
}

function presetMatches(filter: RunFilter, preset: RunPreset): boolean {
  return (
    filter.slow === preset.slow &&
    filter.status.length === preset.status.length &&
    preset.status.every((s) => filter.status.includes(s))
  );
}

/** Failed runs in a window, where the list groups their errors above it (D-2275). */
export function failuresHref(filter: RunFilter): string {
  const failed: RunFilter = {
    ...filter,
    status: ['failed'],
    trigger: null,
    idPrefix: null,
    retrying: false,
    slow: false,
    range: filter.range ?? '24h',
  };
  return `#/runs${stringifySearch({ ...runFilterSearch(failed) })}`;
}

/** The preview's view tabs, then its "Failures grouped by error" link when grouping is on. */
export function RunViews(props: {
  presets: readonly RunPreset[];
  filter: RunFilter;
  onChange: (filter: RunFilter) => void;
  grouping: boolean;
}): JSX.Element {
  const { filter, onChange } = props;
  return (
    <div role="group" aria-label="Views" className="flex flex-wrap items-center gap-1.5">
      {props.presets.map((preset) => {
        const on = presetMatches(filter, preset);
        return (
          <button
            key={preset.key}
            type="button"
            aria-pressed={on}
            className={`h-6.5 rounded-control border px-2.5 text-xs ${on ? 'border-accent bg-accent-subtle text-accent-text' : 'border-border bg-surface text-fg-muted hover:text-fg'}`}
            onClick={() => {
              onChange({
                ...filter,
                // Views are exclusive: Failed after the slow view drops the slow flag.
                status: [...preset.status],
                slow: preset.slow,
                // The duration filter has no index of its own, so it always gets a window.
                range: preset.slow && filter.range === null ? '24h' : filter.range,
              });
            }}
          >
            {preset.label}
          </button>
        );
      })}
      {props.grouping && (
        <a href={failuresHref(filter)} className={buttonClass('ghost', 'gap-1.5 px-2 text-xs')}>
          <TriangleAlert {...ICON} />
          Failures grouped by error
        </a>
      )}
    </div>
  );
}
