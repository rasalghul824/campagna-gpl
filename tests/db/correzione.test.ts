/**
 * Correzione ed eliminazione delle tessere (migrazione 0009).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let ex: string;

async function tessera(targa: string, extra: { numero?: number; nota?: string } = {}): Promise<number> {
  const { rows } = await db.query<{ id: string }>(
    "insert into public.tessere (targa, numero, nota, creata_da) values ($1, $2, $3, $4) returning id",
    [targa, extra.numero ?? null, extra.nota ?? null, mario],
  );
  return Number(rows[0].id);
}

async function riga(tesseraId: number, n: number, litri = 100) {
  await db.query(
    "insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, $2, current_date - 1, $3, $4)",
    [tesseraId, n, litri, mario],
  );
}

const correggi = (id: number, targa: string, numero: number | null, nota: string | null, motivo = "errore di battitura") =>
  errore(db, "select public.correggi_tessera($1, $2, $3, $4, $5)", [id, targa, numero, nota, motivo]);
const elimina = (id: number, motivo = "creata per errore") =>
  errore(db, "select public.elimina_tessera($1, $2)", [id, motivo]);
const targaDi = async (id: number) =>
  (await db.query("select targa, numero, nota from public.tessere where id = $1", [id])).rows[0];

beforeAll(async () => {
  db = await preparaDatabase("test_correzione");
  titolare = await creaUtente(db, { email: "t@test.it", nome: "Titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { email: "m@test.it", nome: "Mario" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex", attivo: false });
});

afterAll(async () => {
  await db?.end();
});

describe("correzione della tessera", () => {
  it("un dipendente corregge la targa di una tessera ancora vuota; resta nel registro", async () => {
    const id = await tessera("AB123DC");
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(await correggi(id, "AB123CD", 7, "  cliente abituale ")).toBeNull();
      expect(await targaDi(id)).toEqual({ targa: "AB123CD", numero: 7, nota: "cliente abituale" });
      await db.query("reset role"); // il registro lo legge solo il titolare: qui lo si legge da amministratore
      const { rows } = await db.query(
        "select utente_id, dettagli from public.registro_attivita where azione = 'correggi_tessera'",
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].utente_id).toBe(mario);
      expect(rows[0].dettagli).toMatchObject({
        tessera_id: id,
        prima: { targa: "AB123DC", numero: null, nota: null },
        dopo: { targa: "AB123CD", numero: 7, nota: "cliente abituale" },
        motivo: "errore di battitura",
      });
    });
  });

  it("una tessera con righe la corregge solo il titolare, e le righe restano sue", async () => {
    const id = await tessera("CD456EF");
    await riga(id, 1, 120);
    await riga(id, 2, 80);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await correggi(id, "CD456FE", null, null);
      expect(e?.code).toBe("42501");
      expect(e?.message).toMatch(/solo il titolare/);
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(await correggi(id, "CD456FE", null, null)).toBeNull();
      const { rows } = await db.query(
        "select litri_totali::text from public.riepilogo_tessere where targa = 'CD456FE'",
      );
      expect(rows).toEqual([{ litri_totali: "200.00" }]);
      expect((await db.query("select 1 from public.tessere where targa = 'CD456EF'")).rows).toHaveLength(0);
    });
  });

  it("anche una riga annullata o un premio rendono la tessera 'non vuota'", async () => {
    const id = await tessera("GH789IL");
    await riga(id, 1, 50);
    await db.query(
      "update public.rifornimenti set annullato_il = now(), annullato_da = $1, motivo_annullamento = 'prova' where tessera_id = $2",
      [titolare, id],
    );
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await correggi(id, "GH789LI", null, null))?.code).toBe("42501");
      expect((await elimina(id))?.code).toBe("42501");
    });
  });

  it("rifiuta targa già usata, targa non valida, numero doppio, nessuna modifica, motivo mancante", async () => {
    const id = await tessera("LM111NP", { numero: 11 });
    await tessera("LM222NP", { numero: 22 });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      const doppia = await correggi(id, "LM222NP", 11, null);
      expect(doppia?.code).toBe("23505");
      expect(doppia?.message).toMatch(/LM222NP ha già/);
      for (const t of ["lm111np", "LM 111 NP", "X1", "", "ABCDEFGHIJK"]) {
        expect((await correggi(id, t, 11, null))?.code, t).toBe("22023");
      }
      expect((await correggi(id, "LM111NP", 22, null))?.message).toMatch(/22 è già assegnato/);
      expect((await correggi(id, "LM111NP", 0, null))?.code).toBe("22023");
      expect((await correggi(id, "LM111NP", 11, "   "))?.message).toMatch(/Nessuna modifica/);
      expect((await correggi(id, "LM111NP", 11, "x".repeat(201)))?.code).toBe("22023");
      expect((await correggi(id, "LM111PN", 11, null, "  "))?.code).toBe("22023");
      expect(await targaDi(id)).toEqual({ targa: "LM111NP", numero: 11, nota: null });
      // Togliere il numero è una modifica valida.
      expect(await correggi(id, "LM111NP", null, null)).toBeNull();
    });
  });

  it("anonimi, account disattivati e titolare senza codice non correggono", async () => {
    const id = await tessera("PQ333RS");
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await correggi(id, "PQ333SR", null, null))?.code).toBe("42501");
      expect((await elimina(id))?.code).toBe("42501");
    });
    for (const chi of [
      { tipo: "utente" as const, id: ex },
      { tipo: "utente" as const, id: titolare, aal: "aal1" as const },
    ]) {
      await come(db, chi, async () => {
        expect((await correggi(id, "PQ333SR", null, null))?.code).toBe("42501");
        expect((await elimina(id))?.code).toBe("42501");
      });
    }
    expect((await targaDi(id)).targa).toBe("PQ333RS");
  });

  it("fuori dalla funzione la targa resta immodificabile, anche nella stessa transazione", async () => {
    const id = await tessera("ST444UV");
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(await correggi(id, "ST444VU", null, null)).toBeNull();
      expect((await errore(db, "update public.tessere set targa = 'ST444UV' where id = $1", [id]))?.code).toBe("42501");
    });
    await come(db, { tipo: "servizio" }, async () => {
      expect((await errore(db, "update public.tessere set targa = 'ZZ000ZZ' where id = $1", [id]))?.code).toBe("42501");
    });
  });

  it("la tessera inesistente dà un errore chiaro", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await correggi(999999, "AA000AA", null, null))?.code).toBe("P0002");
      expect((await elimina(999999))?.code).toBe("P0002");
    });
  });
});

describe("eliminazione della tessera", () => {
  it("un dipendente elimina una tessera vuota; resta copia e registro", async () => {
    const id = await tessera("VZ555AB", { nota: "doppione" });
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(await elimina(id, "  targa  inventata ")).toBeNull();
      expect((await db.query("select 1 from public.tessere where id = $1", [id])).rows).toHaveLength(0);
      // Il dipendente non legge l'archivio.
      expect((await db.query("select * from public.tessere_eliminate")).rows).toHaveLength(0);
      await db.query("reset role"); // registro e archivio letti da amministratore
      const { rows } = await db.query(
        "select utente_id, dettagli from public.registro_attivita where azione = 'elimina_tessera' and (dettagli->>'tessera_id')::bigint = $1",
        [id],
      );
      expect(rows[0].utente_id).toBe(mario);
      expect(rows[0].dettagli).toMatchObject({ targa: "VZ555AB", righe: 0, premi: 0, motivo: "targa inventata" });
      const archivio = await db.query("select dati from public.tessere_eliminate where tessera_id = $1", [id]);
      expect(archivio.rows[0].dati.tessera).toMatchObject({ targa: "VZ555AB", nota: "doppione" });
    });
  });

  it("una tessera con righe e premi la elimina solo il titolare, con copia completa nell'archivio", async () => {
    const id = await tessera("BC666DE", { numero: 66 });
    for (let n = 1; n <= 6; n++) await riga(id, n, 100);
    await db.query("insert into public.bonus (tessera_id, dato_da) values ($1, $2)", [id, mario]);
    await riga(id, 7, 40);

    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await elimina(id))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(await elimina(id, "cliente ha chiesto la cancellazione")).toBeNull();
      expect((await db.query("select 1 from public.tessere where id = $1", [id])).rows).toHaveLength(0);
      expect((await db.query("select 1 from public.rifornimenti where tessera_id = $1", [id])).rows).toHaveLength(0);
      expect((await db.query("select 1 from public.bonus where tessera_id = $1", [id])).rows).toHaveLength(0);

      const { rows } = await db.query("select * from public.tessere_eliminate where tessera_id = $1", [id]);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ targa: "BC666DE", eliminata_da: titolare, motivo: "cliente ha chiesto la cancellazione" });
      expect(rows[0].dati.tessera).toMatchObject({ id, targa: "BC666DE", numero: 66 });
      expect(rows[0].dati.rifornimenti).toHaveLength(7);
      expect(rows[0].dati.bonus).toHaveLength(1);
      expect(rows[0].dati.bonus[0].litri_al_momento).toBe(600);

      // La targa ora è libera: si può creare una tessera nuova.
      expect(await errore(db, "insert into public.tessere (targa) values ('BC666DE')")).toBeNull();
    });
  });

  it("l'archivio non si modifica né si cancella, nemmeno con la chiave segreta", async () => {
    const id = await tessera("FG777HI");
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(await elimina(id)).toBeNull();
      expect(await errore(db, "update public.tessere_eliminate set motivo = 'altro'")).not.toBeNull();
      expect(await errore(db, "delete from public.tessere_eliminate")).not.toBeNull();
      expect(
        await errore(db, "insert into public.tessere_eliminate (tessera_id, targa, dati, motivo, eliminata_da) values (1, 'X', '{}', 'abc', $1)", [titolare]),
      ).not.toBeNull();
    });
    await db.query("begin");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [titolare]);
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: titolare, aal: "aal2" })]);
    await db.query("select public.elimina_tessera($1, 'prova')", [await tessera("FG888HI")]);
    await db.query("commit");
    await come(db, { tipo: "servizio" }, async () => {
      expect(await errore(db, "delete from public.tessere_eliminate")).not.toBeNull();
      expect(await errore(db, "truncate public.tessere_eliminate")).not.toBeNull();
    });
  });

  it("le cancellazioni dirette restano vietate, anche impostando a mano il permesso interno", async () => {
    const id = await tessera("JK999LM");
    await riga(id, 1, 30);
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("select set_config('campagna.eliminazione_tessera', $1, true)", [String(id)]);
      await db.query("select set_config('campagna.correzione_tessera', $1, true)", [String(id)]);
      // Il personale non ha proprio il permesso di cancellare o di cambiare la targa.
      expect((await errore(db, "delete from public.rifornimenti where tessera_id = $1", [id]))?.code).toBe("42501");
      expect((await errore(db, "delete from public.tessere where id = $1", [id]))?.code).toBe("42501");
      expect((await errore(db, "update public.tessere set targa = 'JK999ML' where id = $1", [id]))?.code).toBe("42501");
    });
    await come(db, { tipo: "servizio" }, async () => {
      // Senza il permesso interno, nemmeno la chiave segreta cancella.
      expect((await errore(db, "delete from public.rifornimenti where tessera_id = $1", [id]))?.code).toBe("42501");
      expect((await errore(db, "delete from public.tessere where id = $1", [id]))?.code).toBe("42501");
    });
  });

  it("anon non può eseguire le nuove funzioni; il personale non chiama quella interna", async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
         and p.proname in ('correggi_tessera','elimina_tessera','tessera_da_modificare','motivo_correzione')`,
    );
    expect(rows).toEqual([]);
    const interne = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
         and p.proname in ('tessera_da_modificare','motivo_correzione')`,
    );
    expect(interne.rows).toEqual([]);
  });

  it("la vista di riepilogo mostra la nota", async () => {
    await tessera("NP123QR", { nota: "furgone ditta" });
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select nota from public.riepilogo_tessere where targa = 'NP123QR'");
      expect(rows).toEqual([{ nota: "furgone ditta" }]);
    });
  });
});
