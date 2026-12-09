import "server-only";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

// Supabase client for Server Components, Server Functions and Route Handlers.
// Acts as the signed-in staff member, so row level security applies.
// Create a new one per request.
export async function createClient() {
  // Read cookies first: during prerendering this marks the caller as
  // request-time work, so nothing below runs at build time.
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // proxy.ts refreshes the session, so this can be ignored.
        }
      },
    },
  });
}
