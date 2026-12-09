import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { homeFor } from "@/lib/roles";

// "/" sends signed-in staff to their role's home, everyone else to sign in.
export default function Home() {
  if (!hasSupabaseEnv()) {
    return (
      <main className="mx-auto w-full max-w-xl px-6 py-16">
        <h1 className="font-display text-2xl font-bold">BatchDesk</h1>
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn-soft p-4 text-sm text-warn">
          Supabase is not connected yet. Copy .env.example to .env.local and add your project&apos;s URL and keys.
        </p>
      </main>
    );
  }
  return (
    <Suspense fallback={null}>
      <SendHome />
    </Suspense>
  );
}

async function SendHome() {
  const staff = await getStaff();
  redirect(staff ? homeFor(staff.role) : "/sign-in");
  return null;
}
