"use client";

import { useId, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

/*
 * Dos usos con el mismo aspecto:
 *   Segmented      elige un valor ("Abrir" o "Marcar"). Son botones de radio nativos.
 *   SegmentedTabs  cambia de panel. Si cada opción tiene su propia dirección, son enlaces, no pestañas.
 */

const TRACK = "flex h-field gap-1 rounded-segmented bg-[var(--segmented-track)] p-1";

const SEGMENT =
  "ui-segment grid h-segment cursor-pointer select-none content-center justify-items-center whitespace-nowrap rounded-control px-1 text-control leading-none transition-colors duration-fast";
const REST = "font-medium text-subtle can-hover:text-text pressed:text-text";
const CHOSEN = "bg-action font-semibold text-on-action";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string> {
  /** Qué se está eligiendo. Lo oye quien usa lector de pantalla. */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}

export function Segmented<T extends string>({ label, options, value, onValueChange, className }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx(TRACK, className)}>
      {options.map(option => (
        <label key={option.value} className="relative flex-1">
          <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onValueChange(option.value)} className="peer sr-only" />
          <span
            data-label={option.label}
            className={cx(SEGMENT, "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus", option.value === value ? CHOSEN : REST)}
          >
            {option.label}
          </span>
        </label>
      ))}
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
            className={cx(SEGMENT, "flex-1", tab.value === value ? CHOSEN : REST)}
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
