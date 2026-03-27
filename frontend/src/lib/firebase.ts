// STUB: Firebase removed — all data now served from Supabase.
// This file exists only so legacy imports that haven't been migrated yet don't break the build.
// TODO: Remove this file and migrate each consuming file to Supabase.

export function getDb(): never {
  throw new Error("Firebase has been removed. Use getSupabase() from @/lib/supabase instead.");
}

export function getAuth(): never {
  throw new Error("Firebase Auth has been removed. Use Supabase Auth instead.");
}
