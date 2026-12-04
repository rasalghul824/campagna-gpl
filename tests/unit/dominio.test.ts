import { describe, expect, it } from "vitest";
import { controllaTarga, normalizzaTarga, targaItalianaStandard } from "@/lib/dominio/targa";
import { calcolaSaldo, type RigaPerSaldo } from "@/lib/dominio/saldo";
import { leggiLitri, oggiItalia, schemaRiga } from "@/lib/dominio/rifornimento";
import { SOGLIA_LITRI } from "@/lib/dominio/regole";

const righe = (...litri: number[]): RigaPerSaldo[] => litri.map((l) => ({ litri: l, annullato: false }));

describe("targa", () => {
  it("scritture diverse della stessa targa diventano uguali", () => {
    for (const t of ["AB123CD", "ab123cd", "AB 123 CD", " ab-123-cd ", "A.B.123.C.D"]) {
      expect(normalizzaTarga(t)).toBe("AB123CD");
    }
  });

  it("riconosce il formato italiano attuale", () => {
    expect(targaItalianaStandard("AB123CD")).toBe(true);
    expect(targaItalianaStandard("AO123CD")).toBe(false); // la O non si usa
    expect(targaItalianaStandard("A1234CD")).toBe(false);
  });

  it("accetta targhe estere o vecchie con un avviso, rifiuta quelle impossibili", () => {
    expect(controllaTarga("RM 123456")).toEqual({
      valida: true,
      targa: "RM123456",
      avviso: expect.stringContaining("Formato"),
    });
    expect(controllaTarga("AB123CD")).toEqual({ valida: true, targa: "AB123CD", avviso: null });
    expect(controllaTarga("")).toMatchObject({ valida: false });
    expect(controllaTarga("A-1")).toMatchObject({ valida: false });
    expect(controllaTarga("ABCDEFGHIJK1")).toMatchObject({ valida: false });
  });
});

describe("calcolo del saldo (a 500 litri premio e azzeramento)", () => {
  const bonusDa = (...litri: number[]) => litri.map((l) => ({ litriAlMomento: l, annullato: false }));

  it("la soglia della campagna è 500 litri", () => {
    expect(SOGLIA_LITRI).toBe(500);
  });

  it("499 litri: niente premio, ne manca 1", () => {
    const s = calcolaSaldo(righe(499), []);
    expect(s).toMatchObject({ litriTotali: 499, litriDisponibili: 499, dirittoBonus: false, litriMancanti: 1 });
  });

  it("500 litri esatti: diritto al premio", () => {
    expect(calcolaSaldo(righe(250, 250), [])).toMatchObject({ dirittoBonus: true, litriMancanti: 0 });
  });

  it("dopo il premio si riparte da zero: i litri oltre i 500 si perdono", () => {
    // 520 litri raccolti, premio dato (consuma 520), poi altri 40.
    const s = calcolaSaldo(righe(260, 260, 40), bonusDa(520));
    expect(s).toMatchObject({ litriTotali: 560, bonusDati: 1, litriDisponibili: 40, litriMancanti: 460, dirittoBonus: false, anomalia: null });
  });

  it("più giri di seguito", () => {
    const s = calcolaSaldo(righe(...Array(26).fill(40)), bonusDa(520, 480 + 40));
    expect(s).toMatchObject({ litriTotali: 1040, bonusDati: 2, litriDisponibili: 0, litriMancanti: 500 });
  });

  it("le righe annullate non contano", () => {
    expect(calcolaSaldo([...righe(250, 250), { litri: 300, annullato: true }], []).litriTotali).toBe(500);
  });

  it("annullare un premio restituisce i litri che aveva azzerato", () => {
    const s = calcolaSaldo(righe(260, 260), [{ litriAlMomento: 520, annullato: true }]);
    expect(s).toMatchObject({ bonusDati: 0, litriDisponibili: 520, dirittoBonus: true });
  });

  it("segnala un premio dato prima dei 500 litri", () => {
    const s = calcolaSaldo(righe(450), bonusDa(450));
    expect(s.anomalia).toMatch(/prima dei 500 litri/);
    expect(s).toMatchObject({ bonusSottoSoglia: 1, litriDisponibili: 0 });
  });

  it("i litri disponibili non vanno mai sotto zero", () => {
    // Una riga annullata dopo il premio: i litri consumati superano quelli rimasti.
    const s = calcolaSaldo([{ litri: 260, annullato: false }, { litri: 260, annullato: true }], bonusDa(520));
    expect(s.litriDisponibili).toBe(0);
  });

  it("niente errori di arrotondamento con i decimali", () => {
    // 0,1 + 0,2 in JavaScript fa 0,30000000000000004: qui deve fare 500 esatti.
    const tante = Array.from({ length: 5000 }, () => 0.1);
    expect(calcolaSaldo(righe(...tante), []).litriTotali).toBe(500);
    expect(calcolaSaldo(righe(249.99, 250.01), []).dirittoBonus).toBe(true);
    expect(calcolaSaldo(righe(249.99, 250), []).dirittoBonus).toBe(false);
  });

  it("l'ordine delle righe non cambia il risultato e ricalcolare dà lo stesso valore", () => {
    const a = righe(45.5, 38.2, 51, 60.75, 42.1);
    expect(calcolaSaldo(a, [])).toEqual(calcolaSaldo([...a].reverse(), []));
    expect(calcolaSaldo(a, [])).toEqual(calcolaSaldo(a, []));
  });
});

describe("lettura dei litri", () => {
  it("accetta la virgola italiana e l'unità", () => {
    expect(leggiLitri("45,5")).toBe(45.5);
    expect(leggiLitri("45.50")).toBe(45.5);
    expect(leggiLitri(" 45 ")).toBe(45);
    expect(leggiLitri("45,5 L")).toBe(45.5);
    expect(leggiLitri("38 litri")).toBe(38);
  });

  it("rifiuta scritture ambigue", () => {
    for (const v of ["", "abc", "1.234,5", "45,555", "-5", "4 5", "1e2", null, undefined, NaN]) {
      expect(leggiLitri(v), String(v)).toBeNull();
    }
  });
});

describe("riga di rifornimento", () => {
  const schema = schemaRiga("2026-12-04");

  it("accetta una riga corretta", () => {
    expect(schema.parse({ riga: "3", data: "2026-12-01", litri: "42,3" })).toEqual({
      foglio: 1,
      riga: 3,
      data: "2026-12-01",
      litri: 42.3,
    });
  });

  it("rifiuta litri a zero, negativi o oltre il serbatoio", () => {
    for (const litri of ["0", "-10", "150,01", "999"]) {
      expect(schema.safeParse({ riga: 1, data: "2026-12-01", litri }).success, litri).toBe(false);
    }
    expect(schema.safeParse({ riga: 1, data: "2026-12-01", litri: "150" }).success).toBe(true);
  });

  it("rifiuta date future o inesistenti", () => {
    expect(schema.safeParse({ riga: 1, data: "2026-12-05", litri: "40" }).success).toBe(false);
    expect(schema.safeParse({ riga: 1, data: "2026-02-30", litri: "40" }).success).toBe(false);
    expect(schema.safeParse({ riga: 1, data: "04/12/2026", litri: "40" }).success).toBe(false);
  });

  it("rifiuta righe senza numero", () => {
    expect(schema.safeParse({ riga: "", data: "2026-12-01", litri: "40" }).success).toBe(false);
  });

  it("oggi è calcolato sull'ora italiana", () => {
    // 23:30 UTC del 31 dicembre = già 1 gennaio in Italia.
    expect(oggiItalia(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});
