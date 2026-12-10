import { useState } from "react";

// Shows a form problem on the field it belongs to: a red border on the input
// and a short red line right under it. Forms keep what was typed, so only the
// wrong field needs fixing.

/** Which field is wrong, by field name, and what to fix. */
export type FieldErrors = Partial<Record<string, string>>;

/** The input's usual classes, with the grey border swapped for red when `error` is set. */
export function fieldClass(base: string, error?: string) {
  if (!error) return base;
  return base
    .replace("border-line-strong", "border-bad")
    .replace("bg-white", "bg-bad-soft/40")
    .replace("focus:border-brand", "focus:border-bad")
    .replace("focus:ring-brand/20", "focus:ring-bad/20");
}

/** Props for the input itself: marks it invalid and links it to its message. */
export function invalid(id: string, error?: string) {
  return error ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {};
}

export function FieldError({ id, error, className = "" }: { id: string; error?: string; className?: string }) {
  if (!error) return null;
  return <span id={`${id}-error`} role="alert" className={`text-[12.5px] font-medium text-bad ${className}`}>{error}</span>;
}

/**
 * A key for a <form> that changes after every submit. React refills inputs from
 * their defaultValue after a submit, but not a <select>: a new key rebuilds the
 * form so the select shows what was chosen too.
 */
export function useFormKey(state: object) {
  const [seen, setSeen] = useState({ state, n: 0 });
  if (seen.state !== state) {
    setSeen({ state, n: seen.n + 1 });
    return seen.n + 1;
  }
  return seen.n;
}
