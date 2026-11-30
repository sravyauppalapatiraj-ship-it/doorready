import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-side Supabase client using the service-role key.
 * The MCP server runs server-side only — the service role bypasses RLS so the
 * tools can perform privileged state transitions. NEVER expose this key to the
 * frontend; the frontend uses the anon key only.
 *
 * The client is created lazily so importing this module without env vars set
 * (e.g. during tests) does not throw at load time.
 */
const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (_client) return _client;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured');
  }
  _client = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  return _client;
}

/** Proxy that forwards property access to the lazily-created client. */
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    return Reflect.get(getSupabase(), prop);
  },
});

export function isDbConfigured(): boolean {
  return Boolean(supabaseUrl && serviceRoleKey);
}
