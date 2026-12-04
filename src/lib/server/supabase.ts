import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { envPubblico } from "@/lib/env";

/**
 * Client Supabase per Server Components e Server Actions.
 * Usa la chiave PUBBLICABILE e la sessione dell'utente: il database applica
 * le sue regole (RLS) come se fosse l'utente stesso. Nessun privilegio extra.
 */
export async function creaClientServer() {
  const env = envPubblico();
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chiamato da un Server Component: i cookie li aggiorna il proxy.
        }
      },
    },
  });
}
