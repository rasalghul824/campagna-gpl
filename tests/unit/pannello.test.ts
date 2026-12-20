import { describe, expect, it } from "vitest";
import { cellaCsv, creaCsv } from "@/lib/dominio/csv";
import { contaRifornimenti, ordinaClienti, preparaRicerca, statisticheCampagna, type ClienteRiepilogo } from "@/lib/dominio/ricerca";

const cliente = (targa: string, extra: Partial<ClienteRiepilogo & { rifornimenti: number }> = {}): ClienteRiepilogo & { rifornimenti?: number } => ({
  targa,
  attiva: true,
  litriTotali: 100,
  litriDisponibili: 100,
  bonusDati: 0,
  dirittoBonus: false,
  ultimoRifornimento: "2026-12-01",
  ...extra,
});

describe("preparaRicerca", () => {
  it("normalizza come le targhe e accetta pezzi di targa", () => {
    expect(preparaRicerca(" ab 12")).toEqual({ tipo: "parziale", testo: "AB12", potrebbeEssereTarga: true });
    expect(preparaRicerca("123")).toEqual({ tipo: "parziale", testo: "123", potrebbeEssereTarga: false });
    expect(preparaRicerca("ab-123-cd")).toMatchObject({ testo: "AB123CD", potrebbeEssereTarga: true });
  });

  it("niente caratteri speciali nella ricerca (% e _ non passano)", () => {
    expect(preparaRicerca("%_%")).toEqual({ tipo: "vuota" });
    expect(preparaRicerca("A%B_C")).toMatchObject({ testo: "ABC" });
  });

  it("serve almeno 2 caratteri", () => {
    expect(preparaRicerca("a")).toEqual({ tipo: "troppo-corta" });
    expect(preparaRicerca("   ")).toEqual({ tipo: "vuota" });
  });
});

describe("statisticheCampagna", () => {
  it("somma litri, premi ed euro, separando sotto soglia e annullati", () => {
    const s = statisticheCampagna(
      [cliente("AA111AA", { litriTotali: 520.5, dirittoBonus: true, litriDisponibili: 520.5 }), cliente("BB111BB", { litriTotali: 0.1 }), cliente("CC111CC", { attiva: false, dirittoBonus: true })],
      [
        { litriAlMomento: 510, annullato: false },
        { litriAlMomento: 300, annullato: false },
        { litriAlMomento: 500, annullato: true },
      ],
    );
    expect(s).toEqual({
      tessere: 3,
      tessereAttive: 2,
      litriTotali: 620.6,
      premiDati: 2,
      euroErogati: 10,
      premiSottoSoglia: 1,
      premiAnnullati: 1,
      clientiConDiritto: 1,
    });
  });
});

describe("ordinaClienti", () => {
  it("chi ha diritto al premio viene sempre per primo", () => {
    const lista = [cliente("ZZ111ZZ", { litriDisponibili: 400 }), cliente("AA111AA", { litriDisponibili: 510, dirittoBonus: true }), cliente("MM111MM", { litriDisponibili: 50 })];
    expect(ordinaClienti(lista, "litri").map((c) => c.targa)).toEqual(["AA111AA", "ZZ111ZZ", "MM111MM"]);
    expect(ordinaClienti(lista, "targa").map((c) => c.targa)).toEqual(["AA111AA", "MM111MM", "ZZ111ZZ"]);
  });

  it("ordina per rifornimento più recente, con chi non ne ha in fondo", () => {
    const lista = [cliente("AA111AA", { ultimoRifornimento: null }), cliente("BB111BB", { ultimoRifornimento: "2026-12-03" }), cliente("CC111CC", { ultimoRifornimento: "2026-12-01" })];
    expect(ordinaClienti(lista, "recenti").map((c) => c.targa)).toEqual(["BB111BB", "CC111CC", "AA111AA"]);
  });
});

describe("clienti più fedeli", () => {
  it("conta i rifornimenti per tessera", () => {
    const conteggio = contaRifornimenti([1, 2, 1, 3, 1, 2]);
    expect([...conteggio.entries()].sort()).toEqual([[1, 3], [2, 2], [3, 1]]);
    expect(contaRifornimenti([]).size).toBe(0);
  });

  it("ordina per numero di rifornimenti, senza mettere prima chi ha il premio", () => {
    const lista = [
      cliente("AA111AA", { rifornimenti: 2, dirittoBonus: true, litriDisponibili: 510 }),
      cliente("BB111BB", { rifornimenti: 9 }),
      cliente("CC111CC", { rifornimenti: 0 }),
      cliente("DD111DD"),
    ];
    expect(ordinaClienti(lista, "rifornimenti").map((c) => c.targa)).toEqual(["BB111BB", "AA111AA", "CC111CC", "DD111DD"]);
  });

  it("a parità di rifornimenti vince chi ha più litri, poi la targa", () => {
    const lista = [
      cliente("ZZ111ZZ", { rifornimenti: 4, litriTotali: 100 }),
      cliente("MM111MM", { rifornimenti: 4, litriTotali: 180 }),
      cliente("AA111AA", { rifornimenti: 4, litriTotali: 100 }),
    ];
    expect(ordinaClienti(lista, "rifornimenti").map((c) => c.targa)).toEqual(["MM111MM", "AA111AA", "ZZ111ZZ"]);
  });
});

describe("CSV per Excel", () => {
  it("usa ; e la virgola decimale, con BOM iniziale", () => {
    const csv = creaCsv([{ t: "AB123CD", l: 45.5, d: true }], [
      { titolo: "Targa", valore: (r) => r.t },
      { titolo: "Litri", valore: (r) => r.l },
      { titolo: "Diritto", valore: (r) => r.d },
    ]);
    expect(csv).toBe("﻿Targa;Litri;Diritto\r\nAB123CD;45,5;sì\r\n");
  });

  it("mette tra virgolette i testi con ; o a capo", () => {
    expect(cellaCsv('letto "80"; corretto')).toBe('"letto ""80""; corretto"');
    expect(cellaCsv("riga1\nriga2")).toBe('"riga1\nriga2"');
  });

  it("neutralizza le formule (CSV injection)", () => {
    expect(cellaCsv("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(cellaCsv("+39 333")).toBe("'+39 333");
    expect(cellaCsv("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(cellaCsv(-5)).toBe("-5"); // i numeri veri restano numeri
  });

  it("valori vuoti e non numerici", () => {
    expect(cellaCsv(null)).toBe("");
    expect(cellaCsv(undefined)).toBe("");
    expect(cellaCsv(Number.NaN)).toBe("");
  });
});
