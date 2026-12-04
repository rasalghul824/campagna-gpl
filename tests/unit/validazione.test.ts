import { describe, expect, it } from "vitest";
import { leggiEnvPubblico } from "@/lib/env";
import { schemaAccesso, schemaNuovoUtente } from "@/lib/validazione";

describe("configurazione pubblica", () => {
  const valida = {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890abcdef",
  };

  it("accetta una configurazione corretta", () => {
    expect(leggiEnvPubblico(valida)).toEqual(valida);
  });

  it("segnala per nome le variabili mancanti", () => {
    expect(() => leggiEnvPubblico({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL[\s\S]*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rifiuta http fuori dal computer locale", () => {
    expect(() => leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_URL: "http://abcd.supabase.co" })).toThrow(/https/);
    expect(leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toBeTruthy();
  });

  it("blocca la chiave segreta messa per sbaglio al posto di quella pubblica", () => {
    expect(() =>
      leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_1234567890abcdef" }),
    ).toThrow(/PUBBLICABILE/);
  });
});

describe("modulo di accesso", () => {
  it("normalizza l'email", () => {
    const r = schemaAccesso.parse({ email: "  Mario@Esempio.IT ", password: "password123" });
    expect(r.email).toBe("mario@esempio.it");
  });

  it("rifiuta dati non validi", () => {
    expect(schemaAccesso.safeParse({ email: "non-una-email", password: "password123" }).success).toBe(false);
    expect(schemaAccesso.safeParse({ email: "a@b.it", password: "corta" }).success).toBe(false);
    expect(schemaAccesso.safeParse({ email: "a@b.it", password: "x".repeat(200) }).success).toBe(false);
    expect(schemaAccesso.safeParse({ email: null, password: null }).success).toBe(false);
  });
});

describe("nuovo utente", () => {
  it("accetta solo i due ruoli previsti", () => {
    expect(schemaNuovoUtente.safeParse({ email: "a@b.it", nome: "Mario", ruolo: "dipendente" }).success).toBe(true);
    expect(schemaNuovoUtente.safeParse({ email: "a@b.it", nome: "Mario", ruolo: "admin" }).success).toBe(false);
    expect(schemaNuovoUtente.safeParse({ email: "a@b.it", nome: "  ", ruolo: "titolare" }).success).toBe(false);
  });
});

describe("cambio password", () => {
  const ok = { attuale: "vecchia-password", nuova: "nuova-password-1", ripeti: "nuova-password-1" };
  it("accetta una password nuova valida", async () => {
    const { schemaCambioPassword } = await import("@/lib/validazione");
    expect(schemaCambioPassword.safeParse(ok).success).toBe(true);
  });
  it("rifiuta password corte, troppo semplici, diverse tra loro o uguali alla vecchia", async () => {
    const { schemaCambioPassword } = await import("@/lib/validazione");
    const msg = (d: object) => {
      const r = schemaCambioPassword.safeParse({ ...ok, ...d });
      return r.success ? null : r.error.issues[0].message;
    };
    expect(msg({ nuova: "corta", ripeti: "corta" })).toMatch(/10 caratteri/);
    expect(msg({ nuova: "aaaaaaaaaaaa", ripeti: "aaaaaaaaaaaa" })).toMatch(/semplice/);
    expect(msg({ ripeti: "altra-password-2" })).toMatch(/non coincidono/);
    expect(msg({ attuale: "nuova-password-1" })).toMatch(/diversa/);
  });
});
