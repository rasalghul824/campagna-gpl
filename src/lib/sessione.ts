/**
 * Regole del rinnovo della sessione (vedi src/lib/server/supabase.ts e
 * src/app/sessione/route.ts). Senza dipendenze dal server: si testano da sole.
 */

/** Rinnova il token se scade entro questi minuti (deve superare inattività + intervallo del segnale). */
export const MINUTI_ANTICIPO_RINNOVO = 30;

/** Ogni quanto il browser avvisa il server mentre l'utente lavora. */
export const MINUTI_SEGNALE = 4;

/** È la chiamata con cui Supabase rinnova il token? */
export function richiestaDiRinnovo(input: RequestInfo | URL): boolean {
  const testo = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  try {
    const url = new URL(testo);
    return url.pathname.endsWith("/auth/v1/token") && url.searchParams.get("grant_type") === "refresh_token";
  } catch {
    return false;
  }
}

/** Risposta finta al posto del rinnovo bloccato: errore definitivo, nessun nuovo tentativo. */
export function rispostaRinnovoBloccato(): Response {
  return new Response(
    JSON.stringify({ code: "rinnovo_bloccato", error_code: "rinnovo_bloccato", msg: "Sessione da rinnovare su /sessione" }),
    { status: 400, headers: { "content-type": "application/json" } },
  );
}

/** Il token (scadenza in secondi, come nel JWT) va rinnovato adesso? */
export function rinnovoDaFare(scadenzaSecondi: number | undefined, ora: number): boolean {
  if (typeof scadenzaSecondi !== "number" || !Number.isFinite(scadenzaSecondi)) return true;
  return scadenzaSecondi * 1000 - ora < MINUTI_ANTICIPO_RINNOVO * 60_000;
}
