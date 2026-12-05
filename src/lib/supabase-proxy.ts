import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { envPubblico } from "@/lib/env";
import { OPZIONI_COOKIE_SESSIONE } from "@/lib/cookie-sessione";
import {
  COOKIE_ATTIVITA,
  DURATA_COOKIE_ATTIVITA_S,
  decidiAccesso,
  inattivitaScaduta,
  navigazioneCompleta,
} from "@/lib/instradamento";

/**
 * Eseguito prima di ogni pagina: rinnova la sessione se sta per scadere,
 * chiude quella rimasta inattiva troppo a lungo e manda al login chi non
 * ha fatto l'accesso.
 * Redirect solo per pagine intere: vedi navigazioneCompleta.
 * È un primo filtro: ogni pagina e ogni azione ricontrolla comunque
 * l'utente sul server (vedi src/lib/server/utente.ts), e il database
 * ricontrolla una terza volta con le sue regole.
 */
export async function aggiornaSessione(request: NextRequest) {
  const env = envPubblico();
  let risposta = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: OPZIONI_COOKIE_SESSIONE,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        risposta = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => risposta.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => risposta.headers.set(k, v));
      },
    },
  });

  // getClaims verifica la firma del token: non ci si fida del cookie così com'è.
  const { data } = await supabase.auth.getClaims();
  let autenticato = Boolean(data?.claims?.sub);
  const paginaIntera = navigazioneCompleta(request.method, request.headers);
  const ora = Date.now();

  // Uscita per inattività: deciso qui, sul server, con un cookie che il
  // browser non può leggere. Vale anche se il telefono è rimasto spento
  // o la scheda chiusa: alla riapertura si torna al login.
  if (autenticato && inattivitaScaduta(request.cookies.get(COOKIE_ATTIVITA)?.value, ora)) {
    // Chiude la sessione su Supabase e cancella i cookie (anche nella
    // richiesta, così la pagina vede subito un utente non collegato).
    await supabase.auth.signOut({ scope: "local" });
    autenticato = false;
    if (paginaIntera) {
      const redirect = NextResponse.redirect(new URL("/login?motivo=inattivita", request.url));
      risposta.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      redirect.cookies.delete(COOKIE_ATTIVITA);
      redirect.headers.set("Cache-Control", "private, no-store");
      return redirect;
    }
  }

  const decisione = decidiAccesso(request.nextUrl.pathname, request.nextUrl.search, autenticato, paginaIntera);
  const finale =
    decisione.tipo === "redirect" ? NextResponse.redirect(new URL(decisione.verso, request.url)) : risposta;
  if (decisione.tipo === "redirect") {
    // Conserva i cookie di sessione appena rinnovati.
    risposta.cookies.getAll().forEach((c) => finale.cookies.set(c));
    // Dipende da chi ha fatto l'accesso: non va mai conservato da cache intermedie.
    finale.headers.set("Cache-Control", "private, no-store");
  }

  if (!autenticato) {
    if (request.cookies.has(COOKIE_ATTIVITA)) finale.cookies.delete(COOKIE_ATTIVITA);
  } else {
    // Ogni richiesta dell'utente rinnova l'attività. Una pagina lasciata
    // aperta e ferma la chiude comunque il controllo nel browser
    // (controllo-inattivita.tsx), che dopo il limite porta a /esci.
    finale.cookies.set(COOKIE_ATTIVITA, String(ora), {
      ...OPZIONI_COOKIE_SESSIONE,
      maxAge: DURATA_COOKIE_ATTIVITA_S,
    });
  }
  return finale;
}
