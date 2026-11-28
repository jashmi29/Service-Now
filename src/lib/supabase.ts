import { createClient } from '@supabase/supabase-js';

const defaultSupabaseUrl = 'https://pzvyzslrrlnomfojspwt.supabase.co';
const defaultSupabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6dnl6c2xycmxub21mb2pzcHd0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYzMDgyMzgsImV4cCI6MjEwMTg4NDIzOH0.vujMI5Lm5gmo_k-gM3lHzWO6G-wgDQi0kpcNdmDFMgM';

function getValidUrl(urlStr: unknown): string {
  if (typeof urlStr === 'string' && urlStr.trim().length > 0) {
    const cleanUrl = urlStr.trim().replace(/^["']|["']$/g, '');
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return cleanUrl;
      }
    } catch {
      // Ignore invalid URL and fallback
    }
  }
  return defaultSupabaseUrl;
}

function getValidKey(keyStr: unknown): string {
  if (typeof keyStr === 'string' && keyStr.trim().length > 0) {
    return keyStr.trim().replace(/^["']|["']$/g, '');
  }
  return defaultSupabaseAnonKey;
}

const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL;
const envKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;

const supabaseUrl = getValidUrl(envUrl);
const supabaseAnonKey = getValidKey(envKey);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export const SUPABASE_PROJECT_ID = 'pzvyzslrrlnomfojspwt';


