import { describe, expect, it } from "vitest";
import { controllaCoerenza, descriviDifferenza, trovaDifferenze } from "@/lib/dominio/controlli";
import { interpretaLettura } from "@/lib/dominio/lettura";

const reg = (riga: number, data: string, litri: number, extra: Partial<{ foglio: number; annullato: boolean }> = {}) => ({
  foglio: 1,
  riga,
  data,
  litri,
  annullato: false,
  ...extra,
});
const nuova = (riga: number, data: string, litri: string, foglio = 1) => ({ foglio: String(foglio), riga: String(riga), data, litri });

describe("controllaCoerenza", () => {
  it("nessun avviso per righe in ordine", () => {
    const e = controllaCoerenza([nuova(3, "2026-12-03", "40"), nuova(4, "2026-12-04", "38")], [reg(1, "2026-12-01", 40), reg(2, "2026-12-02", 41)]);
    expect(e.perRiga.size).toBe(0);
    expect(e.generali).toEqual([]);
  });

  it("segnala una data che torna indietro rispetto alla riga precedente", () => {
    const e = controllaCoerenza([nuova(3, "2026-11-20", "40")], [reg(2, "2026-12-02", 41)]);
    expect(e.perRiga.get(0)).toEqual([expect.stringContaining("precedente alla riga 2 (02/12/26)")]);
  });

  it("segnala una riga identica alla precedente (scritta due volte?)", () => {
    const e = controllaCoerenza([nuova(3, "2026-12-02", "41,0")], [reg(2, "2026-12-02", 41)]);
    expect(e.perRiga.get(0)).toEqual([expect.stringContaining("uguale alla riga 2")]);
    const traNuove = controllaCoerenza([nuova(1, "2026-12-02", "30"), nuova(2, "2026-12-02", "30")], []);
    expect(traNuove.perRiga.get(1)).toEqual([expect.stringContaining("uguale alla riga 1")]);
  });

  it("segnala le righe saltate tra l'ultima registrata e le nuove", () => {
    const e = controllaCoerenza([nuova(6, "2026-12-04", "40"), nuova(9, "2026-12-04", "30")], [reg(1, "2026-12-01", 40), reg(2, "2026-12-02", 40)]);
    expect(e.generali).toEqual([expect.stringContaining("Mancano le righe 3–5, 7–8")]);
    const una = controllaCoerenza([nuova(4, "2026-12-04", "40")], [reg(2, "2026-12-02", 40)]);
    expect(una.generali).toEqual([expect.stringContaining("Manca la riga 3")]);
  });

  it("non conta come saltate le righe annullate e reinserite più avanti", () => {
    const e = controllaCoerenza([nuova(2, "2026-12-02", "30")], [reg(1, "2026-12-01", 40), reg(2, "2026-12-02", 80, { annullato: true })]);
    expect(e.generali).toEqual([]);
  });

  it("avvisa se la data è prima dell'inizio della campagna, solo se l'inizio è impostato", () => {
    expect(controllaCoerenza([nuova(1, "2026-11-30", "40")], [], { inizioCampagna: "2026-12-01" }).perRiga.get(0)).toEqual([
      expect.stringContaining("inizio della campagna (01/12/26)"),
    ]);
    expect(controllaCoerenza([nuova(1, "2026-11-30", "40")], [], { inizioCampagna: null }).perRiga.size).toBe(0);
  });

  it("ignora le righe ancora da compilare (data o riga mancanti)", () => {
    const e = controllaCoerenza([nuova(3, "", ""), { foglio: "1", riga: "", data: "2026-12-01", litri: "" }], [reg(2, "2026-12-02", 41)]);
    expect(e.perRiga.size).toBe(0);
    expect(e.generali).toEqual([]);
  });

  it("i fogli sono indipendenti", () => {
    const e = controllaCoerenza([nuova(1, "2026-12-01", "40", 2)], [reg(15, "2026-12-03", 40)]);
    expect(e.perRiga.size).toBe(0);
  });
});

describe("righe già registrate diverse sulla foto (modifica a penna?)", () => {
  const esistenti = [reg(1, "2026-12-01", 40), reg(2, "2026-12-02", 38.5)];

  it("trova litri e date cambiati", () => {
    const d = trovaDifferenze(
      [
        { riga: 1, data: "2026-12-01", litri: "90", incerta: false },
        { riga: 2, data: "2026-12-03", litri: "38,5", incerta: false },
      ],
      esistenti,
      1,
    );
    expect(d.map(descriviDifferenza)).toEqual([
      "Riga 1: registrati 40 L, sulla scheda 90 L",
      "Riga 2: data registrata 02/12/26, sulla scheda 03/12/26",
    ]);
  });

  it("non segnala righe uguali, righe incerte o valori non letti", () => {
    const d = trovaDifferenze(
      [
        { riga: 1, data: "2026-12-01", litri: "40,00", incerta: false },
        { riga: 2, data: "2026-12-09", litri: "99", incerta: true },
        { riga: 2, data: null, litri: null, incerta: false },
      ],
      esistenti,
      1,
    );
    expect(d).toEqual([]);
  });

  it("compare nel risultato della lettura, insieme alle righe nuove", () => {
    const e = interpretaLettura(
      {
        targa: "AB123CD",
        foglio: 1,
        righe: [
          { riga: 1, targa: "AB123CD", data: "2026-12-01", litri: "90", timbro: true, incerta: false },
          { riga: 3, targa: "AB123CD", data: "2026-12-03", litri: "41", timbro: true, incerta: false },
        ],
      },
      { targaAttesa: "AB123CD", esistenti, foglioPredefinito: 1, oggi: "2026-12-04" },
    );
    expect(e).toMatchObject({ ok: true, giaRegistrate: 1, righeNuove: [{ riga: "3" }], differenze: [{ riga: 1 }] });
  });
});
