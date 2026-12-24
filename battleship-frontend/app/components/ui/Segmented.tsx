"use client";

import { useContext, useId, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";
import { FieldContext } from "./fieldLink";

/*
 * Dos usos con el mismo aspecto:
 *   Segmented      elige un valor ("Abrir" o "Marcar"). Son botones de radio nativos.
 *   SegmentedTabs  cambia de panel. Si cada opción tiene su propia dirección, son enlaces, no pestañas.
 */

const TRACK = "flex h-field gap-1 rounded-segmented bg-[var(--segmented-track)] p-1";

const SEGMENT =
  "ui-segment grid h-segment select-none content-center justify-items-center whitespace-nowrap rounded-control px-1 text-control leading-none transition-colors duration-fast";

function look(chosen: boolean, disabled?: boolean) {
  if (disabled) return chosen ? "cursor-not-allowed bg-raised font-semibold text-subtle" : "cursor-not-allowed font-medium text-line-strong";
  return chosen ? "cursor-pointer bg-action font-semibold text-on-action" : "cursor-pointer font-medium text-subtle can-hover:text-text pressed:text-text";
}

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedProps<T extends string | number> {
  /** Qué se está eligiendo. Suelto es obligatorio; dentro de un `Field` lo dice su etiqueta. */
  label?: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Todo el grupo. Para una sola opción, `disabled` en ella. */
  disabled?: boolean;
  className?: string;
}

export function Segmented<T extends string | number>({ label, options, value, onValueChange, disabled, className }: SegmentedProps<T>) {
  const name = useId();
  const field = useContext(FieldContext);
  if (process.env.NODE_ENV !== "production" && !label && !field) console.error("Un Segmented fuera de un Field necesita `label`.");
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={field?.labelId}
      aria-describedby={field?.describedBy}
      aria-invalid={field?.invalid || undefined}
      aria-disabled={disabled || undefined}
      className={cx(TRACK, "aria-[invalid=true]:outline aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-danger", className)}
    >
      {options.map(option => {
        const off = disabled || option.disabled;
        return (
          <label key={option.value} className="relative flex-1">
            <input type="radio" name={name} value={option.value} checked={option.value === value} disabled={off} onChange={() => onValueChange(option.value)} className="peer sr-only" />
            <span
              data-label={option.label}
              className={cx(SEGMENT, "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus", look(option.value === value, off))}
            >
              {option.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export interface SegmentedTab<T extends string> {
  value: T;
  label: string;
  panel: ReactNode;
}

export interface SegmentedTabsProps<T extends string> {
  label: string;
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}

/** Todos los paneles siguen montados: lo escrito en uno no se pierde al ver otro. */
export function SegmentedTabs<T extends string>({ label, tabs, value, onValueChange, className }: SegmentedTabsProps<T>) {
  const id = useId();

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const current = tabs.findIndex(tab => tab.value === value);
    const next = { ArrowRight: (current + 1) % tabs.length, ArrowLeft: (current - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onValueChange(tabs[next].value);
    event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} onKeyDown={move} className={TRACK}>
        {tabs.map(tab => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`${id}-${tab.value}-tab`}
            aria-controls={`${id}-${tab.value}-panel`}
            aria-selected={tab.value === value}
            tabIndex={tab.value === value ? 0 : -1}
            data-label={tab.label}
            onClick={() => onValueChange(tab.value)}
            className={cx(SEGMENT, "flex-1", look(tab.value === value))}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map(tab => (
        <div key={tab.value} role="tabpanel" id={`${id}-${tab.value}-panel`} aria-labelledby={`${id}-${tab.value}-tab`} hidden={tab.value !== value}>
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
