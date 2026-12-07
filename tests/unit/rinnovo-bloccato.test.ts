import { describe, expect, it } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { richiestaDiRinnovo, rispostaRinnovoBloccato } from "@/lib/sessione";

/**
 * Verifica, con la vera libreria di Supabase, il meccanismo usato da
 * creaClientServer: con un token scaduto, il rinnovo non parte verso
 * Supabase (il token di rinnovo resta valido) e nessuno riprova.
 */
const URL_SB = "https://abcd.supabase.co";

function jwt(exp: number) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp, aal: "aal1", role: "authenticated" })}.${Buffer.from("firma").toString("base64url")}`;
}

function cookieSessione(exp: number) {
  const sessione = {
    access_token: jwt(exp),
    refresh_token: "rinnovo-123",
    expires_at: exp,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "u1" },
  };
  return [{ name: "sb-abcd-auth-token", value: `base64-${Buffer.from(JSON.stringify(sessione)).toString("base64url")}` }];
}

function creaClient(exp: number) {
  const chiamate: string[] = [];
  const scritture: string[] = [];
  let bloccato = false;
  const client = createServerClient(URL_SB, "sb_publishable_prova", {
    global: {
      fetch: async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (richiestaDiRinnovo(input)) {
          bloccato = true;
          chiamate.push("rinnovo-bloccato");
          return rispostaRinnovoBloccato();
        }
        chiamate.push(url);
        return new Response(JSON.stringify({ id: "u1" }), { status: 200, headers: { "content-type": "application/json" } });
      },
    },
    cookies: {
      getAll: () => cookieSessione(exp),
      setAll: (c) => {
        if (bloccato) return;
        c.forEach((x) => scritture.push(x.name));
      },
    },
  });
  return { client, chiamate, scritture, bloccato: () => bloccato };
}

describe("rinnovo bloccato fuori da /sessione", () => {
  it("token scaduto: nessuna chiamata di rinnovo a Supabase, nessun cookie toccato, nessun nuovo tentativo", async () => {
    const t = creaClient(Math.floor(Date.now() / 1000) - 60);
    const inizio = Date.now();
    const { data } = await t.client.auth.getClaims();
    expect(data?.claims).toBeFalsy();
    expect(t.bloccato()).toBe(true);
    expect(t.chiamate).toEqual(["rinnovo-bloccato"]);
    expect(t.scritture).toEqual([]);
    expect(Date.now() - inizio).toBeLessThan(500);
  });

  it("token valido: nessun rinnovo, si verifica l'utente normalmente", async () => {
    const t = creaClient(Math.floor(Date.now() / 1000) + 3600);
    const { data, error } = await t.client.auth.getClaims();
    expect(error).toBeNull();
    expect(data?.claims?.sub).toBe("u1");
    expect(t.bloccato()).toBe(false);
    expect(t.chiamate.some((c) => c.endsWith("/auth/v1/user"))).toBe(true);
  });
});
