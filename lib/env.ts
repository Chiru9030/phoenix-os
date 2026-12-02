function readRuntimeVar(name: string): string {
  // Dynamic lookup via global process wrapper prevents Next.js/Turbopack compile-time inlining of NEXT_PUBLIC_* on server runtime.
  const envMap = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return envMap?.[name]?.trim() || '';
}

export const supabaseUrl = (): string => readRuntimeVar('NEXT_PUBLIC_SUPABASE_URL');
export const supabaseAnonKey = (): string =>
  readRuntimeVar('NEXT_PUBLIC_SUPABASE_ANON_KEY') || readRuntimeVar('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
export const supabaseConfigured = (): boolean => !!(supabaseUrl() && supabaseAnonKey());
export const adminConfigured = (): boolean => !!(supabaseConfigured() && readRuntimeVar('SUPABASE_SERVICE_ROLE_KEY'));

export function requireEnv(name: string): string {
  const v =
    name === 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
      ? supabaseAnonKey()
      : name === 'NEXT_PUBLIC_SUPABASE_URL'
        ? supabaseUrl()
        : readRuntimeVar(name);
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}
