import { NextResponse, type NextRequest } from "next/server";
import { creaClientServer } from "@/lib/server/supabase";
import { cancellaAttivita } from "@/lib/server/attivita";
import { motivoUscita } from "@/lib/instradamento";

/**
 * Uscita forzata per account non più abilitati (disattivati dal titolare o
 * senza profilo) o per inattività (?motivo=inattivita, dalla pagina):
 * chiude la sessione e torna al login con un messaggio.
 * L'uscita normale passa dal pulsante "Esci" (azione del server).
 */
export async function GET(request: NextRequest) {
  const supabase = await creaClientServer();
  await supabase.auth.signOut();
  await cancellaAttivita();
  const motivo = motivoUscita(request.nextUrl.searchParams.get("motivo"));
  const risposta = NextResponse.redirect(new URL(`/login?motivo=${motivo}`, request.url));
  risposta.headers.set("Cache-Control", "private, no-store");
  return risposta;
}
