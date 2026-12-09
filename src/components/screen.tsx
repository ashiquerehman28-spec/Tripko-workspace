import { Suspense } from "react";
import { requireStaff, type Staff } from "@/lib/auth";

// Wraps a protected screen: checks sign-in and role for `path`, then renders.
// Keeps the session read inside <Suspense> as Cache Components requires.
export function Screen({ path, children }: { path: string; children: (staff: Staff) => React.ReactNode | Promise<React.ReactNode> }) {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <Guarded path={path}>{children}</Guarded>
    </Suspense>
  );
}

async function Guarded({ path, children }: { path: string; children: (staff: Staff) => React.ReactNode | Promise<React.ReactNode> }) {
  const staff = await requireStaff(path);
  return <>{await children(staff)}</>;
}

export function ScreenSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className="h-9 w-64 animate-pulse rounded-lg bg-[#E9ECF0]" />
      <div className="h-32 animate-pulse rounded-xl bg-[#E9ECF0]" />
      <div className="h-64 animate-pulse rounded-xl bg-[#E9ECF0]" />
    </div>
  );
}

export function PageHeader({ kicker, title, children }: { kicker?: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {kicker && <div className="text-[13px] font-medium text-muted">{kicker}</div>}
        <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">{title}</h1>
      </div>
      {children}
    </header>
  );
}

// Placeholder body for screens built in later phases.
export function ComingSoon({ phase, what }: { phase: number; what: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-white p-8 text-ink-2">
      <div className="text-sm font-semibold text-brand">Phase {phase}</div>
      <p className="mt-2 max-w-xl">{what}</p>
    </div>
  );
}
