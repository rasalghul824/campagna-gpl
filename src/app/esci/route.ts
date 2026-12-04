import { NextResponse, type NextRequest } from "next/server";
import { creaClientServer } from "@/lib/server/supabase";

/**
 * Uscita forzata per account non più abilitati (disattivati dal titolare o
 * senza profilo): chiude la sessione e torna al login con un messaggio.
 * L'uscita normale passa dal pulsante "Esci" (azione del server).
 */
export async function GET(request: NextRequest) {
  const supabase = await creaClientServer();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login?motivo=non-abilitato", request.url));
}
