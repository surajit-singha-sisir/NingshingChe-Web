import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// These are public, publishable browser settings. The service-role key stays in
// the server-only environment and is never imported here.
const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://slcpvmpsynkqdozvlsii.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_KEY as string | undefined) || 'sb_publishable_jqJACnQHmCMcGjt0kG6Sug_ddknIbAA';

let client: SupabaseClient | null = null;

/** Create the browser client lazily so SSR never touches window or localStorage. */
export function supabaseBrowser(): SupabaseClient | null {
  if (import.meta.env.SSR || typeof window === 'undefined') return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'nc.reader.auth',
      },
    });
  }
  return client;
}
