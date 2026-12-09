import { hasSupabaseEnv } from "@/lib/supabase/env";

// Temporary start page for phase 0. Phase 1 replaces it with sign-in and role-based home screens.
export default function Home() {
  const configured = hasSupabaseEnv();
  return (
    <main className="mx-auto w-full max-w-xl px-6 py-16">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 16l20-6-20-6 4 6-4 6z" /></svg>
        </div>
        <h1 className="font-display text-2xl font-bold">BatchDesk</h1>
      </div>
      <p className="mt-6 text-ink-2">Foundation is in place. Next: sign in and role-based menus.</p>
      <div className={`mt-6 rounded-xl border p-4 text-sm ${configured ? "border-ok/30 bg-ok-soft text-ok" : "border-warn/30 bg-warn-soft text-warn"}`}>
        {configured
          ? "Supabase settings found."
          : "Supabase is not connected yet. Copy .env.example to .env.local and add your project's URL and keys."}
      </div>
    </main>
  );
}
