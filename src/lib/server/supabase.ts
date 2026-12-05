import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { envPubblico } from "@/lib/env";
import { OPZIONI_COOKIE_SESSIONE } from "@/lib/cookie-sessione";

/**
 * Client Supabase per Server Components e Server Actions.
 * Usa la chiave PUBBLICABILE e la sessione dell'utente: il database applica
 * le sue regole (RLS) come se fosse l'utente stesso. Nessun privilegio extra.
 */
export async function creaClientServer() {
  // Tutto ciò che dipende dalla sessione va calcolato a ogni richiesta, mai
  // nella pagina pre-generata (il controllo del token usa l'ora corrente).
  await io();
  const env = envPubblico();
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: OPZIONI_COOKIE_SESSIONE,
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
