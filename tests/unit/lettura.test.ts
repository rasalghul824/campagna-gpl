import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { interpretaLettura, tipoImmagine } from "@/lib/dominio/lettura";
import { LetturaNonRiuscita, MESSAGGI_ERRORE, leggiFotoConGemini } from "@/lib/server/gemini";

const OGGI = "2026-12-04";
const contesto = (esistenti: { foglio: number; riga: number; annullato: boolean }[] = []) => ({
  targaAttesa: "AB123CD",
  esistenti,
  foglioPredefinito: 1,
  oggi: OGGI,
});
const riga = (n: number, extra: Partial<Record<string, unknown>> = {}) => ({
  riga: n,
  data: "2026-12-01",
  litri: "40,5",
  timbro: true,
  incerta: false,
  ...extra,
});

describe("interpretaLettura", () => {
  it("propone le righe lette, con la virgola italiana", () => {
    const e = interpretaLettura(
      { targa: "AB 123 CD", foglio: 1, righe: [riga(1), riga(2, { litri: "38.2" })] },
      contesto(),
    );
    expect(e).toMatchObject({
      ok: true,
      targaLetta: "AB123CD",
      targaCoincide: true,
      giaRegistrate: 0,
      avvisi: [],
      righeNuove: [
        { foglio: "1", riga: "1", data: "2026-12-01", litri: "40,5", avviso: null },
        { foglio: "1", riga: "2", litri: "38,2", avviso: null },
      ],
    });
  });

  it("salta le righe già registrate (la stessa tessera fotografata di nuovo)", () => {
    const e = interpretaLettura(
      { targa: "AB123CD", foglio: null, righe: [riga(1), riga(2), riga(3)] },
      contesto([
        { foglio: 1, riga: 1, annullato: false },
        { foglio: 1, riga: 2, annullato: false },
      ]),
    );
    expect(e).toMatchObject({ ok: true, giaRegistrate: 2, righeNuove: [{ riga: "3" }] });
  });

  it("ripropone una riga che era stata annullata", () => {
    const e = interpretaLettura(
      { targa: "AB123CD", foglio: 1, righe: [riga(2)] },
      contesto([{ foglio: 1, riga: 2, annullato: true }]),
    );
    expect(e).toMatchObject({ ok: true, giaRegistrate: 0, righeNuove: [{ riga: "2" }] });
  });

  it("avvisa se la targa sulla foto è diversa o illeggibile", () => {
    const diversa = interpretaLettura({ targa: "ZZ999ZZ", foglio: 1, righe: [riga(1)] }, contesto());
    expect(diversa).toMatchObject({ ok: true, targaCoincide: false, avvisi: [expect.stringContaining("ZZ999ZZ")] });
    const illeggibile = interpretaLettura({ targa: null, foglio: 1, righe: [riga(1)] }, contesto());
    expect(illeggibile).toMatchObject({ ok: true, targaLetta: null, targaCoincide: false });
  });

  it("segna le righe incerte, senza timbro o con valori non validi, senza scartarle", () => {
    const e = interpretaLettura(
      {
        targa: "AB123CD",
        foglio: 1,
        righe: [
          riga(1, { incerta: true }),
          riga(2, { timbro: false }),
          riga(3, { litri: "400" }),
          riga(4, { data: "2026-12-25" }),
          riga(5, { litri: null, data: null, incerta: true }),
        ],
      },
      contesto(),
    );
    if (!e.ok) throw new Error("atteso ok");
    expect(e.righeNuove.map((r) => r.avviso)).toEqual([
      expect.stringContaining("poco leggibile"),
      expect.stringContaining("timbro non visto"),
      expect.stringContaining("più di 150"),
      expect.stringContaining("futuro"),
      expect.stringContaining("poco leggibile"),
    ]);
    expect(e.righeNuove[4]).toMatchObject({ litri: "", data: "" });
  });

  it("usa il foglio letto sulla tessera, se c'è", () => {
    const e = interpretaLettura({ targa: "AB123CD", foglio: 2, righe: [riga(1)] }, contesto([{ foglio: 1, riga: 1, annullato: false }]));
    expect(e).toMatchObject({ ok: true, giaRegistrate: 0, righeNuove: [{ foglio: "2", riga: "1" }] });
  });

  it("tiene una sola volta una riga letta due volte", () => {
    const e = interpretaLettura(
      { targa: "AB123CD", foglio: 1, righe: [riga(3), riga(3, { litri: "10" })] },
      contesto(),
    );
    expect(e).toMatchObject({ ok: true, righeNuove: [{ riga: "3", litri: "40,5" }] });
  });

  it("rifiuta risposte che non rispettano lo schema", () => {
    for (const r of [null, "testo", { righe: "no" }, { targa: "AB123CD", righe: [{ riga: "uno" }] }, { righe: [{ riga: 0 }] }]) {
      expect(interpretaLettura(r, contesto()).ok, JSON.stringify(r)).toBe(false);
    }
  });

  it("avvisa se sulla foto non c'è nessuna riga compilata", () => {
    const e = interpretaLettura({ targa: "AB123CD", foglio: 1, righe: [] }, contesto());
    expect(e).toMatchObject({ ok: true, righeNuove: [], avvisi: [expect.stringContaining("Nessuna riga")] });
  });
});

describe("scheda reale (targa su ogni riga, righe non numerate)", () => {
  it("accetta la targa ripetuta sulle righe e segnala le righe con una targa diversa", () => {
    const e = interpretaLettura(
      {
        targa: "AB123CD",
        foglio: null,
        righe: [riga(1, { targa: "AB 123 CD" }), riga(2, { targa: "AB123CO" }), riga(3, { targa: null })],
      },
      contesto(),
    );
    if (!e.ok) throw new Error("atteso ok");
    expect(e.righeNuove.map((r) => r.avviso)).toEqual([null, expect.stringContaining('targa scritta "AB123CO"'), null]);
  });

  it("le istruzioni descrivono la scheda vera", async () => {
    const { istruzioniGemini } = await import("@/lib/dominio/lettura");
    const testo = istruzioniGemini(OGGI);
    for (const parola of ["SCHEDA N°", "è scritta la TARGA", "TARGA", "LITRI RIFORNIMENTO", "FIRMA OPERATORE E TIMBRO", "contando dall'alto", "TOTALE LITRI ACCUMULATI", OGGI]) {
      expect(testo).toContain(parola);
    }
  });
});

describe("righe vuote in mezzo alla scheda", () => {
  it("Gemini restituisce tutte le 15 righe: si tengono solo le compilate, con la posizione giusta", () => {
    const tutte = Array.from({ length: 15 }, (_, i) => ({ riga: i + 1, vuota: true, targa: null, data: null, litri: null, timbro: false, incerta: false }));
    tutte[0] = { ...riga(1), vuota: false, targa: "AB123CD" } as never;
    tutte[1] = { ...riga(2), vuota: false, targa: "AB123CD" } as never;
    // riga 3 lasciata vuota
    tutte[3] = { ...riga(4, { data: "2026-12-03" }), vuota: false, targa: "AB123CD" } as never;
    const e = interpretaLettura({ targa: "AB123CD", foglio: 1, righe: tutte }, contesto());
    if (!e.ok) throw new Error("atteso ok");
    expect(e.righeNuove.map((r) => r.riga)).toEqual(["1", "2", "4"]);
  });

  it("una riga non vuota ma illeggibile resta, da compilare a mano", () => {
    const e = interpretaLettura(
      { targa: "AB123CD", foglio: 1, righe: [{ riga: 1, vuota: false, targa: null, data: null, litri: null, timbro: false, incerta: true }] },
      contesto(),
    );
    expect(e).toMatchObject({ ok: true, righeNuove: [{ riga: "1", litri: "", data: "" }] });
  });

  it("le istruzioni chiedono tutte le 15 righe, comprese le vuote", async () => {
    const { istruzioniGemini } = await import("@/lib/dominio/lettura");
    expect(istruzioniGemini(OGGI)).toMatch(/ESATTAMENTE 15 voci/);
  });
});

describe("tipoImmagine", () => {
  it("riconosce JPEG, PNG e WEBP dai primi byte", () => {
    expect(tipoImmagine(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoImmagine(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(tipoImmagine(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
  });

  it("rifiuta tutto il resto, anche se si chiama .jpg", () => {
    expect(tipoImmagine(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(tipoImmagine(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(tipoImmagine(new Uint8Array([]))).toBeNull();
  });
});

describe("chiamata a Gemini", () => {
  const foto = { dati: new Uint8Array([0xff, 0xd8, 0xff]), tipo: "image/jpeg" };
  const rispostaOk = (testo: string) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: testo }] } }] }), { status: 200 });

  beforeEach(() => {
    process.env.GEMINI_PAUSA_RIPROVA_MS = "0";
    process.env.GEMINI_API_KEY = "AQ.chiave-di-prova-0000000000";
    delete process.env.GEMINI_MODEL;
  });
  afterEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  async function tipoErrore(p: Promise<unknown>) {
    try {
      await p;
      return "nessuno";
    } catch (e) {
      return e instanceof LetturaNonRiuscita ? e.tipo : `altro: ${(e as Error).message}`;
    }
  }

  it("invia la foto con la chiave nell'intestazione (non nell'indirizzo) e chiede JSON a schema fisso", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const finta = (async (u: string, i: RequestInit) => {
      url = u;
      init = i;
      return rispostaOk('{"targa":"AB123CD","foglio":1,"righe":[]}');
    }) as unknown as typeof fetch;
    const r = await leggiFotoConGemini(foto, OGGI, finta);
    expect(r).toEqual({ targa: "AB123CD", foglio: 1, righe: [] });
    expect(url).toContain("gemini-3.5-flash-lite:generateContent");
    expect(url).not.toContain("AQ.");
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("AQ.chiave-di-prova-0000000000");
    const corpo = JSON.parse(String(init?.body));
    expect(corpo.generationConfig).toMatchObject({ temperature: 0, responseMimeType: "application/json" });
    expect(corpo.contents[0].parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: "/9j/" });
  });

  it("usa il modello indicato in GEMINI_MODEL", async () => {
    process.env.GEMINI_MODEL = "gemini-3.6-flash";
    let url = "";
    const finta = (async (u: string) => {
      url = u;
      return rispostaOk('{"righe":[]}');
    }) as unknown as typeof fetch;
    await leggiFotoConGemini(foto, OGGI, finta);
    expect(url).toContain("gemini-3.6-flash:generateContent");
  });

  it("classifica gli errori per dare il messaggio giusto al dipendente", async () => {
    const con = (r: Response | Error) =>
      (async () => {
        if (r instanceof Error) throw r;
        return r;
      }) as unknown as typeof fetch;
    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });

    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("", { status: 429 }))))).toBe("quota");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("", { status: 403 }))))).toBe("chiave");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("API key not valid", { status: 400 }))))).toBe("chiave");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("bad image", { status: 400 }))))).toBe("rifiutata");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("", { status: 503 }))))).toBe("rete");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new TypeError("fetch failed"))))).toBe("rete");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(abort)))).toBe("tempo");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(rispostaOk("non è json"))))).toBe("risposta");
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, con(new Response("{}", { status: 200 }))))).toBe("risposta");
  });

  it("un errore momentaneo (rete o 503) viene riprovato una volta", async () => {
    let chiamate = 0;
    const primaGiuBoPoiOk = (async () => {
      chiamate++;
      if (chiamate === 1) return new Response("", { status: 503 });
      return rispostaOk('{"righe":[]}');
    }) as unknown as typeof fetch;
    expect(await leggiFotoConGemini(foto, OGGI, primaGiuBoPoiOk)).toEqual({ righe: [] });
    expect(chiamate).toBe(2);

    chiamate = 0;
    const primaReteKo = (async () => {
      chiamate++;
      if (chiamate === 1) throw new TypeError("fetch failed");
      return rispostaOk('{"righe":[]}');
    }) as unknown as typeof fetch;
    expect(await leggiFotoConGemini(foto, OGGI, primaReteKo)).toEqual({ righe: [] });

    chiamate = 0;
    const quota = (async () => {
      chiamate++;
      return new Response("", { status: 429 });
    }) as unknown as typeof fetch;
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, quota))).toBe("quota");
    expect(chiamate).toBe(1); // la quota esaurita non si riprova subito
  });

  it("senza chiave non chiama nessuno", async () => {
    delete process.env.GEMINI_API_KEY;
    let chiamato = false;
    const finta = (async () => {
      chiamato = true;
      return rispostaOk("{}");
    }) as unknown as typeof fetch;
    expect(await tipoErrore(leggiFotoConGemini(foto, OGGI, finta))).toBe("non-configurato");
    expect(chiamato).toBe(false);
  });

  it("ogni errore ha un messaggio che invita a proseguire a mano", () => {
    for (const m of Object.values(MESSAGGI_ERRORE)) expect(m).toMatch(/mano/);
  });
});
