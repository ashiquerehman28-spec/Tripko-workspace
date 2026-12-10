"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

// True while the browser has no network connection.
export function useOffline() {
  return useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
}

// Bar at the top of every screen while the connection is down. While offline,
// links and form submits are held so the person stays on the screen and keeps
// what they typed (otherwise the browser shows its own offline error page).
export function OfflineBanner() {
  const offline = useOffline();
  const [held, setHeld] = useState(0);
  useEffect(() => {
    if (!offline) return;
    const hold = (e: Event) => {
      if (e.type === "click") {
        const a = (e.target as Element).closest?.("a[href]");
        const href = a?.getAttribute("href") ?? "";
        if (!a || href.startsWith("tel:") || href.startsWith("mailto:") || href.startsWith("#")) return;
      }
      e.preventDefault();
      e.stopPropagation();
      setHeld((n) => n + 1);
    };
    document.addEventListener("click", hold, true);
    document.addEventListener("submit", hold, true);
    return () => {
      document.removeEventListener("click", hold, true);
      document.removeEventListener("submit", hold, true);
    };
  }, [offline]);
  if (!offline) return null;
  return (
    <div role="status" key={held} className={`sticky top-0 z-50 flex items-center justify-center gap-2 bg-bad px-4 py-2.5 text-center text-sm font-semibold text-white ${held ? "animate-[offline-shake_.35s]" : ""}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01" /></svg>
      {held
        ? "No internet connection. What you typed is kept here; press the button again when you are back online."
        : "No internet connection. Nothing will be saved until you are back online."}
    </div>
  );
}
