import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { creaClientServer } from "@/lib/server/supabase";
import { cancellaAttivita, segnaAttivita } from "@/lib/server/attivita";
import { COOKIE_ATTIVITA, MINUTI_INATTIVITA_SERVER, inattivitaScaduta } from "@/lib/instradamento";
import { rinnovoDaFare } from "@/lib/sessione";

/**
 * Unico punto in cui la sessione si rinnova (vedi src/lib/server/supabase.ts).
 *
 * POST: segnale del browser mentre l'utente lavora (all'apertura della
 *       pagina e ogni pochi minuti di attività). Aggiorna l'ora dell'ultima
 *       attività e rinnova il token con largo anticipo sulla scadenza.
 *       204 = tutto a posto; 401 = sessione finita (il browser va al login).
 * GET:  ripiego per una pagina che ha trovato il token già scaduto:
 *       rinnova e torna alla home (o al login se non si può).
 */
export async function POST() {
  const esito = await aggiorna();
  if (esito === "ok") return senzaCache(new NextResponse(null, { status: 204 }));
  return senzaCache(NextResponse.json({ motivo: esito }, { status: 401 }));
}

export async function GET(request: NextRequest) {
  const esito = await aggiorna();
  const verso = esito === "ok" ? "/" : esito === "inattivita" ? "/login?motivo=inattivita" : "/login";
  return senzaCache(NextResponse.redirect(new URL(verso, request.url)));
}

async function aggiorna(): Promise<"ok" | "inattivita" | "assente"> {
  const supabase = await creaClientServer({ consentiRinnovo: true });
  // Se il token è già scaduto, qui Supabase lo rinnova e salva i cookie.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return "assente";

  const ora = Date.now();
  const attivita = (await cookies()).get(COOKIE_ATTIVITA)?.value;
  if (inattivitaScaduta(attivita, ora, MINUTI_INATTIVITA_SERVER)) {
    await supabase.auth.signOut();
    await cancellaAttivita();
    return "inattivita";
  }

  if (rinnovoDaFare(claims.exp, ora)) {
    const { error } = await supabase.auth.refreshSession();
    if (error) console.error(`[sessione] rinnovo non riuscito: ${error.message}`);
  }
  await segnaAttivita();
  return "ok";
}

function senzaCache(r: NextResponse) {
  r.headers.set("Cache-Control", "private, no-store");
  return r;
}
