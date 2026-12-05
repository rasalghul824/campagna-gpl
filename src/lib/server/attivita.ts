import "server-only";
import { cookies } from "next/headers";
import { OPZIONI_COOKIE_SESSIONE } from "@/lib/cookie-sessione";
import { COOKIE_ATTIVITA, DURATA_COOKIE_ATTIVITA_S } from "@/lib/instradamento";

/** Segna "attivo adesso": da chiamare quando si apre una sessione (login, verifica). */
export async function segnaAttivita() {
  const c = await cookies();
  c.set(COOKIE_ATTIVITA, String(Date.now()), { ...OPZIONI_COOKIE_SESSIONE, maxAge: DURATA_COOKIE_ATTIVITA_S });
}

/** Da chiamare all'uscita. */
export async function cancellaAttivita() {
  const c = await cookies();
  c.delete(COOKIE_ATTIVITA);
}
