/**
 * Prova di ripristino completa: dati in un database → backup (come fa lo script)
 * → database nuovo con le migrazioni → script di ripristino → stessi dati e saldi.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";
import { TABELLE_RIPRISTINO, sqlRipristino, type DatiRipristino } from "@/lib/dominio/ripristino";

let origine: Client;
let destinazione: Client;
let titolare: string;
let mario: string;

async function esporta(db: Client): Promise<DatiRipristino> {
  const dati = {} as DatiRipristino;
  for (const t of TABELLE_RIPRISTINO) {
    // Come il backup via Supabase: le righe in JSON.
    const { rows } = await db.query(`select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') as j from public.${t} x`);
    dati[t] = rows[0].j;
  }
  return dati;
}

const saldi = (db: Client) =>
  db
    .query("select targa, litri_totali::text, litri_disponibili::text, bonus_dati, diritto_bonus from public.riepilogo_tessere order by targa")
    .then((r) => r.rows);

beforeAll(async () => {
  origine = await preparaDatabase("test_ripristino_origine");
  titolare = await creaUtente(origine, { email: "t@test.it", nome: "Titolare", ruolo: "titolare" });
  mario = await creaUtente(origine, { email: "m@test.it", nome: "Mario «il veloce» O'Brien" });

  // Un po' di storia: righe, una annullata, un premio, una nota con caratteri strani.
  const { rows } = await origine.query<{ id: string }>(
    `insert into public.tessere (targa, nota, creata_da) values ('AB123CD', 'nota con $$ dollari e '' apici', $1) returning id`,
    [mario],
  );
  const id = rows[0].id;
  await origine.query("insert into public.tessere (targa, creata_da) values ('XY999ZZ', $1)", [mario]);
  for (let r = 1; r <= 6; r++) {
    await origine.query(
      "insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, $2, current_date - $3::int, 95.5, $4)",
      [id, r, 20 - r, mario],
    );
  }
  await origine.query("insert into public.bonus (tessera_id, dato_da) values ($1, $2)", [id, mario]);
  await origine.query(
    "insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, 7, current_date, 30, $2)",
    [id, mario],
  );
  await origine.query(
    "update public.rifornimenti set annullato_il = now(), annullato_da = $1, motivo_annullamento = 'letto male' where tessera_id = $2 and riga = 2",
    [titolare, id],
  );
  await origine.query("insert into public.registro_attivita (utente_id, azione, dettagli) values ($1, 'accesso', '{\"nota\":\"$ripristino0$\"}')", [mario]);
  // Una tessera eliminata (migrazione 0009): la sua copia nell'archivio va ripristinata.
  await origine.query("insert into public.tessere (targa, creata_da) values ('ERR0RE1', $1)", [mario]);
  await origine.query("select set_config('request.jwt.claim.sub', $1, false)", [titolare]);
  await origine.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: titolare, aal: "aal2" })]);
  await origine.query("select public.elimina_tessera((select id from public.tessere where targa = 'ERR0RE1'), 'targa sbagliata')");
  await origine.query("select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false)");

  destinazione = await preparaDatabase("test_ripristino_destinazione");
});

afterAll(async () => {
  await origine?.end();
  await destinazione?.end();
});

describe("ripristino da backup", () => {
  it("ricostruisce dati, date, autori, annullamenti e saldi identici", async () => {
    const dati = await esporta(origine);
    expect(dati.tessere_eliminate).toHaveLength(1);
    // Gli account si ricreano prima, con gli stessi id (come fa `npm run ripristina`).
    const account = await origine.query("select id, email from auth.users");
    for (const a of account.rows) await destinazione.query("insert into auth.users (id, email) values ($1, $2)", [a.id, a.email]);

    await destinazione.query(sqlRipristino(dati));

    for (const t of TABELLE_RIPRISTINO) {
      expect(await esporta(destinazione).then((d) => d[t]), t).toEqual(dati[t]);
    }
    expect(await saldi(destinazione)).toEqual(await saldi(origine));
  });

  it("dopo il ripristino le regole funzionano di nuovo (controlli riattivati)", async () => {
    await destinazione.query("begin");
    const e = await errore(destinazione, "delete from public.rifornimenti");
    await destinazione.query("rollback");
    expect(e?.message).toMatch(/non si cancellano/);
    await come(destinazione, { tipo: "utente", id: mario }, async () => {
      // I nuovi numeri progressivi ripartono dopo quelli ripristinati.
      const { rows } = await destinazione.query(
        "insert into public.tessere (targa) values ('NUOVA01') returning id",
      );
      const max = await destinazione.query("select max(id) as m from public.tessere where targa <> 'NUOVA01'");
      expect(Number(rows[0].id)).toBeGreaterThan(Number(max.rows[0].m));
    });
  });

  it("rifiuta il ripristino su un database che contiene già dati", async () => {
    const dati = await esporta(origine);
    await expect(destinazione.query(sqlRipristino(dati))).rejects.toThrow(/non è vuoto/);
    await destinazione.query("rollback").catch(() => {});
  });
});
