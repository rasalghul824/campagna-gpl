import { describe, expect, it } from "vitest";
import { MINUTI_ANTICIPO_RINNOVO, MINUTI_SEGNALE, richiestaDiRinnovo, rinnovoDaFare, rispostaRinnovoBloccato } from "@/lib/sessione";
import { MINUTI_INATTIVITA, MINUTI_INATTIVITA_SERVER } from "@/lib/instradamento";

const base = "https://abcd.supabase.co/auth/v1";

describe("blocco del rinnovo fuori da /sessione", () => {
  it("riconosce solo la chiamata di rinnovo del token", () => {
    expect(richiestaDiRinnovo(`${base}/token?grant_type=refresh_token`)).toBe(true);
    expect(richiestaDiRinnovo(new URL(`${base}/token?grant_type=refresh_token`))).toBe(true);
    expect(richiestaDiRinnovo(new Request(`${base}/token?grant_type=refresh_token`, { method: "POST" }))).toBe(true);
  });

  it("lascia passare login, verifica utente, database e codice a due passaggi", () => {
    expect(richiestaDiRinnovo(`${base}/token?grant_type=password`)).toBe(false);
    expect(richiestaDiRinnovo(`${base}/user`)).toBe(false);
    expect(richiestaDiRinnovo(`${base}/factors/123/verify`)).toBe(false);
    expect(richiestaDiRinnovo("https://abcd.supabase.co/rest/v1/profili?select=*")).toBe(false);
    expect(richiestaDiRinnovo("non è un indirizzo")).toBe(false);
  });

  it("la risposta finta è un errore definitivo (Supabase non riprova)", async () => {
    const r = rispostaRinnovoBloccato();
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ code: "rinnovo_bloccato" });
  });
});

describe("quando rinnovare il token", () => {
  const ora = 1_800_000_000_000;
  const min = 60_000;

  it("rinnova se scade entro il margine, non prima", () => {
    expect(rinnovoDaFare((ora + 60 * min) / 1000, ora)).toBe(false);
    expect(rinnovoDaFare((ora + (MINUTI_ANTICIPO_RINNOVO + 1) * min) / 1000, ora)).toBe(false);
    expect(rinnovoDaFare((ora + (MINUTI_ANTICIPO_RINNOVO - 1) * min) / 1000, ora)).toBe(true);
    expect(rinnovoDaFare((ora - min) / 1000, ora)).toBe(true);
    expect(rinnovoDaFare(undefined, ora)).toBe(true);
  });

  it("con l'uso normale il token non scade mai mentre si lavora", () => {
    // Tra l'ultimo segnale e la richiesta successiva passano al massimo
    // l'intervallo del segnale più il tempo di inattività ammesso dal server.
    expect(MINUTI_ANTICIPO_RINNOVO).toBeGreaterThan(MINUTI_SEGNALE + MINUTI_INATTIVITA_SERVER);
    expect(MINUTI_INATTIVITA_SERVER).toBeGreaterThan(MINUTI_INATTIVITA);
  });
});
