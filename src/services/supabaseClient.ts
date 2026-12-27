import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawPublicKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  '';

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// Bloqueia uso acidental de chave secreta no navegador
const isPublicKeySafe =
  rawPublicKey.length > 20 && !rawPublicKey.startsWith('sb_secret_');

export const isSupabaseConfigured: boolean =
  isValidHttpUrl(rawUrl) && isPublicKeySafe;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawPublicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const dataBackendMode: 'supabase' | 'demo' = isSupabaseConfigured
  ? 'supabase'
  : 'demo';
