import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { envPubblico } from "@/lib/env";
import { OPZIONI_COOKIE_SESSIONE } from "@/lib/cookie-sessione";
import { richiestaDiRinnovo, rispostaRinnovoBloccato } from "@/lib/sessione";

/** Client che hanno trovato il token scaduto e non hanno potuto rinnovarlo. */
const rinnoviBloccati = new WeakSet<object>();

/** Il token di questo client era scaduto? (va rinnovato da /sessione) */
export function rinnovoNecessario(client: object): boolean {
  return rinnoviBloccati.has(client);
}

/**
 * Client Supabase per pagine, azioni e route.
 * Usa la chiave PUBBLICABILE e la sessione dell'utente: il database applica
 * le sue regole (RLS) come se fosse l'utente stesso. Nessun privilegio extra.
 *
 * Rinnovo della sessione: per non pagare un passaggio in più a ogni richiesta
 * l'app non ha un proxy davanti alle pagine. Il rinnovo del token lo fa solo
 * /sessione (`consentiRinnovo: true`), che il browser chiama mentre l'utente
 * lavora. Qui il rinnovo è bloccato di proposito: Supabase dà un token di
 * rinnovo nuovo a ogni uso, e una pagina non può salvare cookie; se lo usasse
 * senza salvarlo, il successivo verrebbe rifiutato e l'utente sbattuto fuori.
 * Se il token risulta scaduto, la richiesta di rinnovo non parte nemmeno
 * (nessun token consumato) e la sessione resta intatta per /sessione.
 */
export async function creaClientServer(opzioni: { consentiRinnovo?: boolean } = {}) {
  // Tutto ciò che dipende dalla sessione va calcolato a ogni richiesta, mai
  // nella pagina pre-generata (il controllo del token usa l'ora corrente).
  await io();
  const env = envPubblico();
  const cookieStore = await cookies();
  let bloccato = false;
  const segnaposto: { client?: object } = {};

  const client = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: OPZIONI_COOKIE_SESSIONE,
      global: opzioni.consentiRinnovo
        ? undefined
        : {
            fetch: async (input, init) => {
              if (richiestaDiRinnovo(input)) {
                bloccato = true;
                if (segnaposto.client) rinnoviBloccati.add(segnaposto.client);
                return rispostaRinnovoBloccato();
              }
              return fetch(input, init);
            },
          },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // Dopo un rinnovo bloccato Supabase prova a cancellare la sessione:
          // non va fatto, la rinnoverà /sessione.
          if (bloccato) return;
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Chiamato durante il disegno di una pagina: lì i cookie non si
            // possono scrivere (succede solo uscendo, e /esci li cancella).
          }
        },
      },
    },
  );
  segnaposto.client = client;
  return client;
}
