import { useId, useRef, type JSX } from 'react';

const LENGTH = 6;
// The boxes share the row, so six of them still fit a 320 px screen (REQ-256).
const BOX =
  'h-12 w-full min-w-0 rounded-control border border-border-strong bg-surface text-center font-mono text-xl';

/**
 * A six-digit code as six single-digit boxes, as the app preview's sign-in code screen draws it.
 * The value is the digits typed so far, in order; typing or pasting fills from the box in use,
 * dropping spaces and dashes, and Backspace on an empty box clears the one before it.
 */
export function CodeBoxes(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}): JSX.Element {
  const id = useId();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (index: number): void => {
    boxes.current[Math.min(index, LENGTH - 1)]?.focus();
  };
  const put = (index: number, typed: string): void => {
    const added = typed.replace(/[^0-9]/g, '');
    // Boxes fill in order, so a digit typed past the end lands in the next empty box.
    const from = Math.min(index, props.value.length);
    const next = (props.value.slice(0, from) + added).slice(0, LENGTH);
    props.onChange(next);
    focus(next.length);
  };
  return (
    <div className="grid gap-1">
      <span id={`${id}-label`} className="label-caps">
        {props.label}
      </span>
      <div role="group" aria-labelledby={`${id}-label`} className="grid max-w-72 grid-cols-6 gap-2">
        {Array.from({ length: LENGTH }, (_, index) => (
          <input
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            className={BOX}
            aria-label={`Digit ${String(index + 1)} of ${String(LENGTH)}`}
            inputMode="numeric"
            // Only the first box takes the app's or the phone's offered code, whole.
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            disabled={props.disabled}
            value={props.value[index] ?? ''}
            onFocus={(event) => {
              event.currentTarget.select();
            }}
            onChange={(event) => {
              const typed = event.target.value;
              // Typing over a selected digit leaves just the new one; a paste brings several.
              const own = props.value[index] ?? '';
              put(
                index,
                typed.length > 1 && typed.startsWith(own) ? typed.slice(own.length) : typed,
              );
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Backspace' || (props.value[index] ?? '') !== '') return;
              event.preventDefault();
              if (index === 0) return;
              props.onChange(props.value.slice(0, index - 1));
              focus(index - 1);
            }}
          />
        ))}
      </div>
    </div>
  );
}
