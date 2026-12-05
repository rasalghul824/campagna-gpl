import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { envPubblico } from "@/lib/env";
import { decidiAccesso, navigazioneCompleta } from "@/lib/instradamento";

/**
 * Eseguito prima di ogni pagina: rinnova la sessione se sta per scadere
 * e manda al login chi non ha fatto l'accesso.
 * Redirect solo per pagine intere: vedi navigazioneCompleta.
 * È un primo filtro: ogni pagina e ogni azione ricontrolla comunque
 * l'utente sul server (vedi src/lib/server/utente.ts), e il database
 * ricontrolla una terza volta con le sue regole.
 */
export async function aggiornaSessione(request: NextRequest) {
  const env = envPubblico();
  let risposta = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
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
  const autenticato = Boolean(data?.claims?.sub);

  const decisione = decidiAccesso(
    request.nextUrl.pathname,
    request.nextUrl.search,
    autenticato,
    navigazioneCompleta(request.method, request.headers),
  );
  if (decisione.tipo === "redirect") {
    const redirect = NextResponse.redirect(new URL(decisione.verso, request.url));
    // Dipende da chi ha fatto l'accesso: non va mai conservato da cache intermedie.
    redirect.headers.set("Cache-Control", "private, no-store");
    // Conserva i cookie di sessione appena rinnovati.
    risposta.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return risposta;
}
