import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Smartfamilie-projektet i Supabase. URL og publishable key er offentlige værdier
// (beskyttet af Row Level Security), så de må gerne ligge i koden. Kan overskrives med .env.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://hdesjxfxxixdgahlzulo.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_H7gNR59wlU1AqeddjUriLA_cdO3ZShf'

export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kolmers-auth' } })
  : null
