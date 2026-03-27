import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = ReturnType<typeof createClient<any>>;

// Browser client (singleton) — uses anon key, respects RLS
let browserClient: AnyClient | null = null;
export function getSupabase(): AnyClient {
  if (!browserClient) browserClient = createClient<any>(url, anonKey);
  return browserClient;
}

// Server client — uses service role, bypasses RLS (use in API routes only)
export function getSupabaseAdmin(): AnyClient {
  return createClient<any>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}
