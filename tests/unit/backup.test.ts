import { describe, expect, it } from "vitest";
import { confrontaBackup, type TabelleBackup } from "@/lib/dominio/backup";

const backup: TabelleBackup = {
  tessere: [
    { id: 1, targa: "AB123CD" },
    { id: 2, targa: "XY999ZZ" },
  ],
  rifornimenti: [
    { tessera_id: 1, litri: "300.00", annullato_il: null },
    { tessera_id: 1, litri: "250.00", annullato_il: null },
    { tessera_id: 1, litri: "80.00", annullato_il: "2026-12-01T10:00:00Z" },
    { tessera_id: 2, litri: "40.50", annullato_il: null },
  ],
  bonus: [{ tessera_id: 1, litri_al_momento: "550.00", annullato_il: null }],
};

describe("confrontaBackup", () => {
  it("dal backup si riottengono gli stessi saldi del database", () => {
    const esito = confrontaBackup(backup, [
      { id: 1, targa: "AB123CD", litri_totali: "550", litri_disponibili: "0", bonus_dati: 1 },
      { id: 2, targa: "XY999ZZ", litri_totali: "40.5", litri_disponibili: "40.5", bonus_dati: 0 },
    ]);
    expect(esito).toEqual({ tessereControllate: 2, differenze: [], mancanti: [] });
  });

  it("segnala saldi diversi e tessere assenti dal backup", () => {
    const esito = confrontaBackup(backup, [
      { id: 1, targa: "AB123CD", litri_totali: "630", litri_disponibili: "80", bonus_dati: 1 },
      { id: 3, targa: "NUOVA01", litri_totali: "0", litri_disponibili: "0", bonus_dati: 0 },
    ]);
    expect(esito.differenze).toEqual([expect.stringContaining("AB123CD")]);
    expect(esito.mancanti).toEqual(["NUOVA01"]);
  });
});
