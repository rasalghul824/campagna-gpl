import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";
import { contaRifornimenti } from "@/lib/dominio/ricerca";

let db: Client;
let mario: string;
let ex: string;
let titolare: string;

beforeAll(async () => {
  db = await preparaDatabase("test_pannello");
  mario = await creaUtente(db, { email: "m@test.it", nome: "Mario" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex", attivo: false });
  titolare = await creaUtente(db, { email: "t@test.it", nome: "Titolare", ruolo: "titolare" });
  const { rows } = await db.query<{ id: string }>("insert into public.tessere (targa, creata_da) values ('AB123CD', $1) returning id", [mario]);
  const id = rows[0].id;
  await db.query("insert into public.tessere (targa, creata_da) values ('XY999ZZ', $1), ('AB777EF', $1)", [mario]);
  await db.query(
    `insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values
     ($1, 1, current_date - 5, 40, $2), ($1, 2, current_date - 3, 40, $2), ($1, 3, current_date - 1, 40, $2)`,
    [id, mario],
  );
  // La riga più recente viene annullata: l'ultimo rifornimento valido è quello di 3 giorni fa.
  await db.query(
    "update public.rifornimenti set annullato_il = now(), annullato_da = $1, motivo_annullamento = 'prova' where tessera_id = $2 and riga = 3",
    [mario, id],
  );
});

afterAll(async () => {
  await db?.end();
});

describe("riepilogo per l'elenco clienti", () => {
  it("ultimo rifornimento valido e ultimo premio", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query(
        "select targa, ultimo_rifornimento = current_date - 3 as giusto, ultimo_premio from public.riepilogo_tessere where targa = 'AB123CD'",
      );
      expect(rows[0]).toEqual({ targa: "AB123CD", giusto: true, ultimo_premio: null });
    });
  });

  it("ricerca per parte di targa (come fa l'app)", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select targa from public.riepilogo_tessere where targa ilike '%AB%' order by targa");
      expect(rows.map((r) => r.targa)).toEqual(["AB123CD", "AB777EF"]);
    });
  });

  it("anonimi e account disattivati non vedono l'elenco", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, "select * from public.riepilogo_tessere"))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: ex }, async () => {
      expect((await db.query("select * from public.riepilogo_tessere")).rows).toHaveLength(0);
    });
  });
});

describe("conteggio dei rifornimenti (clienti più fedeli)", () => {
  // Stessa lettura di conteggioRifornimenti() in src/lib/server/tessere.ts.
  const LETTURA = "select tessera_id from public.rifornimenti where annullato_il is null order by id";
  const perTarga = async () => {
    const conteggio = contaRifornimenti((await db.query(LETTURA)).rows.map((r) => Number(r.tessera_id)));
    const { rows } = await db.query("select id, targa from public.tessere order by targa");
    return Object.fromEntries(rows.map((t) => [t.targa, conteggio.get(Number(t.id)) ?? 0]));
  };

  it("il titolare ottiene il numero giusto, senza le righe annullate", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(await perTarga()).toEqual({ AB123CD: 2, AB777EF: 0, XY999ZZ: 0 });
    });
  });

  it("titolare senza codice, anonimi e account disattivati non leggono nulla", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal1" }, async () => {
      expect((await db.query(LETTURA)).rows).toHaveLength(0);
    });
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, LETTURA))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: ex }, async () => {
      expect((await db.query(LETTURA)).rows).toHaveLength(0);
    });
  });
});
