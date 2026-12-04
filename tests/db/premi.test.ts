import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase, urlDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let ex: string;

async function tessera(targa: string, litri: number[]): Promise<number> {
  const { rows } = await db.query<{ id: string }>("insert into public.tessere (targa, creata_da) values ($1, $2) returning id", [targa, mario]);
  const id = Number(rows[0].id);
  for (const [i, l] of litri.entries()) {
    await db.query(
      "insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, $2, current_date - 1, $3, $4)",
      [id, i + 1, l, mario],
    );
  }
  return id;
}

async function disponibili(id: number) {
  const { rows } = await db.query("select litri_disponibili::float as l, bonus_dati as b from public.calcola_riepilogo($1)", [id]);
  return { litri: rows[0].l as number, premi: rows[0].b as number };
}

beforeAll(async () => {
  db = await preparaDatabase("test_premi");
  titolare = await creaUtente(db, { email: "t@test.it", nome: "Titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { email: "m@test.it", nome: "Mario" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex", attivo: false });
});

afterAll(async () => {
  await db?.end();
});

describe("registra_premio", () => {
  it("registra il premio, azzera i litri e lo scrive nel registro", async () => {
    const id = await tessera("PA111PA", [130, 130, 130, 130]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select public.registra_premio($1)::float as l", [id]);
      expect(rows[0].l).toBe(520);
      expect(await disponibili(id)).toEqual({ litri: 0, premi: 1 });
      await db.query("reset role");
      const reg = await db.query(
        "select utente_id, dettagli from public.registro_attivita where azione = 'premio_dato' order by id desc limit 1",
      );
      expect(reg.rows[0]).toEqual({ utente_id: mario, dettagli: { tessera_id: id, litri: 520, sotto_soglia: false } });
    });
  });

  it("doppio tocco: il secondo premio viene rifiutato (non ci sono litri da azzerare)", async () => {
    const id = await tessera("PB111PB", [130, 130, 130, 130]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      await db.query("select public.registra_premio($1)", [id]);
      const e = await errore(db, "select public.registra_premio($1)", [id]);
      expect(e?.code).toBe("22023");
      expect(e?.message).toMatch(/già registrato/);
      expect(await disponibili(id)).toEqual({ litri: 0, premi: 1 });
    });
  });

  it("un premio sotto i 500 litri è possibile (decide il dipendente) ma resta segnato", async () => {
    const id = await tessera("PC111PC", [100, 100, 100]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select public.registra_premio($1)::float as l", [id]);
      expect(rows[0].l).toBe(300);
      await db.query("reset role");
      const reg = await db.query(
        "select dettagli->>'sotto_soglia' as s from public.registro_attivita where azione = 'premio_dato' order by id desc limit 1",
      );
      expect(reg.rows[0].s).toBe("true");
    });
  });

  it("anonimi, account disattivati e tessere disattivate: niente premio", async () => {
    const id = await tessera("PD111PD", [130, 130, 130, 130]);
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, "select public.registra_premio($1)", [id]))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: ex }, async () => {
      expect((await errore(db, "select public.registra_premio($1)", [id]))?.code).toBe("42501");
    });
    await db.query("update public.tessere set attiva = false where id = $1", [id]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "select public.registra_premio($1)", [id]))?.code).toBe("22023");
    });
  });

  it("annullato dal titolare, il premio restituisce i litri e se ne può registrare uno nuovo", async () => {
    const id = await tessera("PE111PE", [130, 130, 130, 130]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      await db.query("select public.registra_premio($1)", [id]);
    });
    const { rows } = await db.query("select id from public.bonus where tessera_id = $1", [id]);
    // Fuori da "come" il premio di prova è stato annullato dal rollback: lo si ricrea da amministratore.
    expect(rows).toHaveLength(0);
    const b = await db.query<{ id: string }>("insert into public.bonus (tessera_id, dato_da) values ($1, $2) returning id", [id, mario]);
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("select public.annulla_bonus($1, 'segnato sulla targa sbagliata')", [b.rows[0].id]);
      expect(await disponibili(id)).toEqual({ litri: 520, premi: 0 });
      const { rows: r2 } = await db.query("select public.registra_premio($1)::float as l", [id]);
      expect(r2[0].l).toBe(520);
    });
  });
});

describe("due premi nello stesso istante sulla stessa tessera", () => {
  it("ne passa uno solo", async () => {
    const id = await tessera("PF111PF", [130, 130, 130, 130]);
    const altro = new Client({ connectionString: urlDatabase("test_premi") });
    await altro.connect();
    try {
      const comeMario = async (c: Client) => {
        await c.query("begin");
        await c.query("set local role authenticated");
        await c.query("select set_config('request.jwt.claim.sub', $1, true)", [mario]);
      };
      await comeMario(db);
      await comeMario(altro);

      await db.query("select public.registra_premio($1)", [id]); // A: premio in corso, tessera bloccata
      const secondo = altro.query("select public.registra_premio($1)", [id]).then(
        () => "registrato",
        (e: { code?: string }) => e.code,
      ); // B: aspetta A
      await new Promise((r) => setTimeout(r, 300));
      await db.query("commit");

      expect(await secondo).toBe("22023");
      await altro.query("rollback");
      expect(await disponibili(id)).toEqual({ litri: 0, premi: 1 });
    } finally {
      await altro.end();
    }
  });
});
