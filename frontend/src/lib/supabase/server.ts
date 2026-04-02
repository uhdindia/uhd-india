import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = ReturnType<typeof createClient<any>>;

// ─── Server-only admin client — uses service role, bypasses RLS ───────────────
// This file must NEVER be imported from client components or hooks.
// The "server-only" import above causes a build error if that happens.
export function getSupabaseAdmin(): AnyClient {
  return createClient<any>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}
