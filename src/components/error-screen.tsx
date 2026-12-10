"use client";

import { useEffect } from "react";
import { useOffline } from "./offline-banner";

// Shown in place of a screen when loading it fails: says plainly when the
// connection is down, and loads the screen again once it is back.
export function ErrorScreen({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const offline = useOffline();
  // Load the screen again as soon as the connection is back.
  useEffect(() => {
    window.addEventListener("online", reset);
    return () => window.removeEventListener("online", reset);
  }, [reset]);

  return (
    <div role="alert" className="max-w-lg rounded-2xl border border-line bg-white p-8">
      {offline ? (
        <>
          <h1 className="font-display text-2xl font-bold">No internet connection</h1>
          <p className="mt-2 text-ink-2">Check your Wi-Fi or mobile data. This screen will load again by itself when you are back online.</p>
        </>
      ) : (
        <>
          <h1 className="font-display text-2xl font-bold">This screen could not load</h1>
          <p className="mt-2 text-ink-2">Your internet is working, so the problem is on our side. Try again; if it keeps happening, tell the admin.</p>
        </>
      )}
      <button onClick={reset} className="mt-6 h-11 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark">Try again</button>
    </div>
  );
}
