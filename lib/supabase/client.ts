import { createBrowserClient } from '@supabase/ssr';
import { supabaseAnonKey } from '@/lib/env';

/** Browser client: resolves runtime container config first, falling back to build-time NEXT_PUBLIC env. */
export function createClient() {
  const ds = typeof document !== 'undefined' ? document.body?.dataset : undefined;
  const runtimeUrl = ds?.supabaseUrl?.trim();
  const runtimeAnon = ds?.supabaseAnonKey?.trim();
  const url =
    runtimeUrl && runtimeUrl.startsWith('http')
      ? runtimeUrl
      : (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '');
  const key =
    runtimeAnon ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    supabaseAnonKey();
  if (!url || !key) {
    throw new Error('Supabase runtime configuration is missing. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return createBrowserClient(url, key);
}
