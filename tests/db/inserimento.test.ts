import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";

let db: Client;
let mario: string;
let ex: string;
let tessera: number;

const ieri = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

async function contaRighe() {
  const { rows } = await db.query("select count(*)::int as n from public.rifornimenti where tessera_id = $1", [tessera]);
  return rows[0].n as number;
}

beforeAll(async () => {
  db = await preparaDatabase("test_inserimento");
  mario = await creaUtente(db, { email: "m@test.it", nome: "Mario" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex", attivo: false });
  const { rows } = await db.query("insert into public.tessere (targa, creata_da) values ('AB123CD', $1) returning id", [mario]);
  tessera = Number(rows[0].id);
});

afterAll(async () => {
  await db?.end();
});

const chiama = (righe: unknown) =>
  `select public.aggiungi_rifornimenti(${tessera}, '${JSON.stringify(righe).replace(/'/g, "''")}'::jsonb) as n`;

describe("inserimento di più righe", () => {
  it("salva tutte le righe insieme, a nome di chi le inserisce, e lo scrive nel registro", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query(
        chiama([
          { riga: 1, data: ieri(), litri: 40.5 },
          { riga: 2, data: ieri(), litri: 38 },
        ]),
      );
      expect(rows[0].n).toBe(2);
      const righe = await db.query("select inserito_da, litri from public.rifornimenti order by riga");
      expect(righe.rows).toEqual([
        { inserito_da: mario, litri: "40.50" },
        { inserito_da: mario, litri: "38.00" },
      ]);
      await db.query("reset role");
      const reg = await db.query(
        "select dettagli->>'righe' as righe from public.registro_attivita where azione = 'aggiungi_righe'",
      );
      expect(reg.rows).toEqual([{ righe: "2" }]);
    });
  });

  it("tutto o niente: una riga sbagliata blocca anche le altre", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(
        db,
        chiama([
          { riga: 1, data: ieri(), litri: 40 },
          { riga: 2, data: ieri(), litri: 0 }, // sbagliata
        ]),
      );
      expect(e).not.toBeNull();
      expect(await contaRighe()).toBe(0);
    });
  });

  it("doppio tocco su Salva: la seconda volta non duplica nulla", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const righe = [
        { riga: 5, data: ieri(), litri: 41 },
        { riga: 6, data: ieri(), litri: 39 },
      ];
      await db.query(chiama(righe));
      const e = await errore(db, chiama(righe));
      expect(e?.code).toBe("23505");
      expect(await contaRighe()).toBe(2);
    });
  });

  it("una riga già registrata blocca l'intero salvataggio", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      await db.query(chiama([{ riga: 7, data: ieri(), litri: 41 }]));
      const e = await errore(
        db,
        chiama([
          { riga: 8, data: ieri(), litri: 30 },
          { riga: 7, data: ieri(), litri: 30 },
        ]),
      );
      expect(e?.code).toBe("23505");
      expect(await contaRighe()).toBe(1);
    });
  });

  it("rifiuta liste vuote, troppo lunghe o non valide", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, chiama([])))?.code).toBe("22023");
      const tante = Array.from({ length: 31 }, (_, i) => ({ riga: i + 1, data: ieri(), litri: 10 }));
      expect((await errore(db, chiama(tante)))?.code).toBe("22023");
      expect(await errore(db, chiama({ riga: 1 }))).not.toBeNull();
      expect(await errore(db, chiama([{ riga: 1, data: "ieri", litri: 10 }]))).not.toBeNull();
    });
  });

  it("anonimi e account disattivati non possono inserire", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, chiama([{ riga: 1, data: ieri(), litri: 10 }])))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: ex }, async () => {
      expect((await errore(db, chiama([{ riga: 1, data: ieri(), litri: 10 }])))?.code).toBe("42501");
    });
  });

  it("non si può dichiarare un'origine diversa da quelle previste", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(
        db,
        `select public.aggiungi_rifornimenti(${tessera}, '[{"riga":1,"data":"${ieri()}","litri":10}]'::jsonb, 'inventata')`,
      );
      expect(e).not.toBeNull();
    });
  });
});
