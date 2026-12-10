"use client";

// Shown in place of a staff screen when loading it fails (e.g. the network dropped).
export default function StaffError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="max-w-lg rounded-2xl border border-line bg-white p-8">
      <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-ink-2">This screen could not load. Check your internet connection and try again. If it keeps happening, tell the admin.</p>
      <button onClick={reset} className="mt-6 h-11 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark">Try again</button>
    </div>
  );
}
