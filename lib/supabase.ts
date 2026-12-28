import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente do Supabase (servidor básico), opcional.
 *
 * O app funciona em dois modos:
 * - Sem as variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY:
 *   modo local, como sempre foi (localStorage + login local de admin).
 * - Com as variáveis definidas (no Vercel ou num .env.local): modo servidor,
 *   com dados sincronizados, login de admin via Supabase Auth e presença por link.
 *
 * A chave anon (publishable) é pública por natureza: ela vai no navegador de
 * qualquer visitante. Quem protege os dados são as políticas RLS do banco
 * (ver supabase/schema.sql). A chave service_role NUNCA deve entrar aqui.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()

export function isSupabaseConfigured(): boolean {
  return Boolean(url && anonKey)
}

let client: SupabaseClient | null = null

/** Retorna o cliente do Supabase, ou null no modo local (sem variáveis). */
export function getSupabase(): SupabaseClient | null {
  if (!url || !anonKey) return null
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        // Sessão do admin persistida no navegador e renovada automaticamente.
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }
  return client
}
