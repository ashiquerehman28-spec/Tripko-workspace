import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

// Service-role client: bypasses row level security.
// Only for server code that has already checked access itself, such as the
// public traveller form (which validates the form-link token first).
// Never import this from a Client Component.
export function createAdminClient() {
  const { url } = supabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing SUPABASE_SECRET_KEY (server only).");
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
