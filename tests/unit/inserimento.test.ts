import { describe, expect, it } from "vitest";
import { prossimaRiga, validaLotto } from "@/lib/dominio/inserimento";

const OGGI = "2026-12-04";

describe("validaLotto", () => {
  it("accetta righe corrette", () => {
    const esito = validaLotto(
      [
        { foglio: "1", riga: "3", data: "2026-12-01", litri: "40,5" },
        { foglio: "1", riga: "4", data: "2026-12-03", litri: "38" },
      ],
      [{ foglio: 1, riga: 1, annullato: false }],
      OGGI,
    );
    expect(esito).toEqual({
      valido: true,
      righe: [
        { foglio: 1, riga: 3, data: "2026-12-01", litri: 40.5 },
        { foglio: 1, riga: 4, data: "2026-12-03", litri: 38 },
      ],
    });
  });

  it("segnala la posizione esatta delle righe sbagliate", () => {
    const esito = validaLotto(
      [
        { riga: "1", data: "2026-12-01", litri: "40" },
        { riga: "2", data: "2026-12-09", litri: "40" },
        { riga: "3", data: "2026-12-01", litri: "0" },
      ],
      [],
      OGGI,
    );
    expect(esito).toMatchObject({
      valido: false,
      errori: [
        { indice: 1, messaggio: expect.stringMatching(/futuro/) },
        { indice: 2, messaggio: expect.stringMatching(/zero/) },
      ],
    });
  });

  it("rifiuta righe già registrate sulla tessera", () => {
    const esito = validaLotto([{ riga: "2", data: "2026-12-01", litri: "40" }], [{ foglio: 1, riga: 2, annullato: false }], OGGI);
    expect(esito).toMatchObject({ valido: false, errori: [{ indice: 0, messaggio: expect.stringMatching(/già registrata/) }] });
  });

  it("una riga annullata si può reinserire", () => {
    const esito = validaLotto([{ riga: "2", data: "2026-12-01", litri: "40" }], [{ foglio: 1, riga: 2, annullato: true }], OGGI);
    expect(esito.valido).toBe(true);
  });

  it("rifiuta la stessa riga ripetuta nel modulo, ma non la stessa riga su un altro foglio", () => {
    expect(
      validaLotto(
        [
          { riga: "5", data: "2026-12-01", litri: "40" },
          { riga: "5", data: "2026-12-02", litri: "30" },
        ],
        [],
        OGGI,
      ),
    ).toMatchObject({ valido: false, errori: [{ indice: 1, messaggio: expect.stringMatching(/ripetuta/) }] });
    expect(
      validaLotto(
        [
          { foglio: "1", riga: "5", data: "2026-12-01", litri: "40" },
          { foglio: "2", riga: "5", data: "2026-12-02", litri: "30" },
        ],
        [],
        OGGI,
      ).valido,
    ).toBe(true);
  });

  it("rifiuta liste vuote, troppo lunghe o non liste", () => {
    expect(validaLotto([], [], OGGI)).toMatchObject({ valido: false, generale: expect.any(String) });
    expect(validaLotto("ciao", [], OGGI)).toMatchObject({ valido: false });
    const tante = Array.from({ length: 31 }, (_, i) => ({ riga: String(i + 1), data: "2026-12-01", litri: "10" }));
    expect(validaLotto(tante, [], OGGI)).toMatchObject({ valido: false, generale: expect.stringMatching(/30/) });
  });
});

describe("prossimaRiga", () => {
  it("parte da foglio 1 riga 1 su una tessera nuova", () => {
    expect(prossimaRiga([])).toEqual({ foglio: 1, riga: 1 });
  });

  it("propone la riga dopo l'ultima del foglio più recente, ignorando le annullate", () => {
    expect(
      prossimaRiga([
        { foglio: 1, riga: 12, annullato: false },
        { foglio: 2, riga: 3, annullato: false },
        { foglio: 2, riga: 4, annullato: true },
      ]),
    ).toEqual({ foglio: 2, riga: 4 });
  });
});
