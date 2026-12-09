"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy link", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }}
      className={className}
    >
      <span aria-live="polite">{done ? "Copied ✓" : label}</span>
    </button>
  );
}
