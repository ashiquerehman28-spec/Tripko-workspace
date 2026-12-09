"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

// Supabase client for Client Components (runs in the browser as the signed-in staff member).
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
