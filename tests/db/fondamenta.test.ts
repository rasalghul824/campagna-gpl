import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string; // dipendente
let lucia: string; // dipendente
let ex: string; // dipendente disattivato
let senzaProfilo: string;

beforeAll(async () => {
  db = await preparaDatabase("test_fondamenta");
  titolare = await creaUtente(db, { email: "titolare@test.it", nome: "Titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { email: "mario@test.it", nome: "Mario" });
  lucia = await creaUtente(db, { email: "lucia@test.it", nome: "Lucia" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex dipendente", attivo: false });
  const r = await db.query<{ id: string }>("insert into auth.users (email) values ('nessuno@test.it') returning id");
  senzaProfilo = r.rows[0].id;
  // Un evento di partenza nel registro, scritto da Mario.
  await db.query("insert into public.registro_attivita (utente_id, azione) values ($1, 'accesso')", [mario]);
});

afterAll(async () => {
  await db?.end();
});

describe("senza login (anonimo)", () => {
  it("non può leggere i profili", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      const e = await errore(db, "select * from public.profili");
      expect(e?.code).toBe("42501"); // permesso negato
    });
  });

  it("non può leggere né scrivere il registro", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, "select * from public.registro_attivita"))?.code).toBe("42501");
      expect(
        (await errore(db, "insert into public.registro_attivita (utente_id, azione) values ($1, 'prova')", [mario]))
          ?.code,
      ).toBe("42501");
    });
  });

  it("non può usare le funzioni sui ruoli", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, "select public.e_titolare()"))?.code).toBe("42501");
    });
  });
});

describe("dipendente", () => {
  it("vede solo il proprio profilo", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select id, nome from public.profili");
      expect(rows).toEqual([{ id: mario, nome: "Mario" }]);
    });
  });

  it("non può promuoversi a titolare", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const r = await db.query("update public.profili set ruolo = 'titolare' where id = $1", [mario]);
      expect(r.rowCount).toBe(0);
    });
    const { rows } = await db.query("select ruolo from public.profili where id = $1", [mario]);
    expect(rows[0].ruolo).toBe("dipendente");
  });

  it("non può modificare o disattivare un collega", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const r = await db.query("update public.profili set attivo = false where id = $1", [lucia]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("non può creare né cancellare profili", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(db, "insert into public.profili (id, nome, ruolo) values ($1, 'X', 'titolare')", [
        senzaProfilo,
      ]);
      expect(e?.code).toBe("42501");
      expect((await errore(db, "delete from public.profili where id = $1", [lucia]))?.code).toBe("42501");
    });
  });

  it("scrive nel registro solo a proprio nome", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(await errore(db, "insert into public.registro_attivita (azione) values ('accesso')")).toBeNull();
      const e = await errore(db, "insert into public.registro_attivita (utente_id, azione) values ($1, 'accesso')", [
        lucia,
      ]);
      expect(e?.code).toBe("42501");
    });
  });

  it("non può leggere il registro", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query("select * from public.registro_attivita");
      expect(rows).toHaveLength(0);
    });
  });

  it("non può falsificare la data di un evento", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      await db.query("insert into public.registro_attivita (azione, creato_il) values ('prova_data', '2000-01-01')");
      // Si rilegge come amministratore (Mario non può leggere il registro).
      await db.query("reset role");
      const { rows } = await db.query(
        "select creato_il from public.registro_attivita where azione = 'prova_data' order by id desc limit 1",
      );
      expect(new Date(rows[0].creato_il).getFullYear()).toBeGreaterThan(2020);
    });
  });
});

describe("titolare", () => {
  it("vede tutti i profili", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      const { rows } = await db.query("select id from public.profili");
      expect(rows).toHaveLength(4);
    });
  });

  it("può disattivare un dipendente", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      const r = await db.query("update public.profili set attivo = false where id = $1", [lucia]);
      expect(r.rowCount).toBe(1);
    });
  });

  it("non può cambiare l'id di un profilo", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      const e = await errore(db, "update public.profili set id = gen_random_uuid() where id = $1", [lucia]);
      expect(e?.code).toBe("42501");
    });
  });

  it("non può togliersi il ruolo o disattivarsi da solo", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect(
        (await errore(db, "update public.profili set ruolo = 'dipendente' where id = $1", [titolare]))?.code,
      ).toBe("42501");
      expect((await errore(db, "update public.profili set attivo = false where id = $1", [titolare]))?.code).toBe(
        "42501",
      );
    });
  });

  it("legge il registro", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      const { rows } = await db.query("select utente_id, azione from public.registro_attivita");
      expect(rows).toContainEqual({ utente_id: mario, azione: "accesso" });
    });
  });

  it("non può modificare né cancellare il registro", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await errore(db, "update public.registro_attivita set azione = 'altro'"))?.code).toBe("42501");
      expect((await errore(db, "delete from public.registro_attivita"))?.code).toBe("42501");
    });
  });
});

describe("account disattivati o senza profilo", () => {
  it("un dipendente disattivato vede il proprio profilo (per sapere che è disattivato) ma non può scrivere", async () => {
    await come(db, { tipo: "utente", id: ex }, async () => {
      const { rows } = await db.query("select attivo from public.profili");
      expect(rows).toEqual([{ attivo: false }]);
      const e = await errore(db, "insert into public.registro_attivita (azione) values ('accesso')");
      expect(e?.code).toBe("42501");
    });
  });

  it("un titolare disattivato perde i poteri da titolare", async () => {
    const t2 = await creaUtente(db, { email: "t2@test.it", nome: "Vecchio titolare", ruolo: "titolare", attivo: false });
    await come(db, { tipo: "utente", id: t2 }, async () => {
      const { rows } = await db.query("select id from public.profili");
      expect(rows).toEqual([{ id: t2 }]);
      expect((await db.query("select * from public.registro_attivita")).rows).toHaveLength(0);
    });
    await db.query("delete from public.profili where id = $1", [t2]);
  });

  it("un account senza profilo non vede nulla", async () => {
    await come(db, { tipo: "utente", id: senzaProfilo }, async () => {
      expect((await db.query("select * from public.profili")).rows).toHaveLength(0);
      const { rows } = await db.query("select public.ruolo_corrente() as r, public.e_titolare() as t");
      expect(rows[0]).toEqual({ r: null, t: false });
    });
  });
});

describe("registro: blocco valido per chiunque", () => {
  it("nemmeno la chiave segreta (service role) può modificare o cancellare", async () => {
    await come(db, { tipo: "servizio" }, async () => {
      expect((await errore(db, "update public.registro_attivita set azione = 'altro'"))?.code).toBe("42501");
      expect((await errore(db, "delete from public.registro_attivita"))?.code).toBe("42501");
    });
  });

  it("nemmeno l'amministratore del database può svuotarlo", async () => {
    await db.query("begin");
    try {
      const e = await errore(db, "truncate public.registro_attivita");
      expect(e?.code).toBe("42501");
    } finally {
      await db.query("rollback");
    }
  });

  it("rifiuta azioni con nomi non validi", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      for (const azione of ["", "A", "DROP TABLE", "accesso; --", "x".repeat(60)]) {
        const e = await errore(db, "insert into public.registro_attivita (azione) values ($1)", [azione]);
        expect(e, `azione "${azione}"`).not.toBeNull();
      }
    });
  });
});

describe("controllo generale", () => {
  it("tutte le tabelle del schema public hanno le regole RLS attive", async () => {
    const { rows } = await db.query(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(rows).toEqual([]);
  });

  it("il ruolo anon non ha alcun permesso sulle tabelle", async () => {
    const { rows } = await db.query(
      "select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'",
    );
    expect(rows).toEqual([]);
  });
});

describe("titolare: verifica in due passaggi obbligatoria", () => {
  it("con la sola password (aal1) non ha i poteri del titolare né del personale", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal1" }, async () => {
      const { rows } = await db.query("select public.e_titolare() as t, public.e_personale() as p");
      expect(rows[0]).toEqual({ t: false, p: false });
    });
  });

  it("con la sola password vede solo il proprio profilo (all'app serve per chiedere il codice)", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal1" }, async () => {
      const { rows } = await db.query("select id, ruolo from public.profili");
      expect(rows).toEqual([{ id: titolare, ruolo: "titolare" }]);
    });
  });

  it("con la sola password non legge il registro, non modifica profili, non tocca le tessere", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal1" }, async () => {
      expect((await db.query("select * from public.registro_attivita")).rowCount).toBe(0);
      const r = await db.query("update public.profili set attivo = false where id = $1", [mario]);
      expect(r.rowCount).toBe(0);
      expect((await db.query("select * from public.tessere")).rowCount).toBe(0);
      expect((await errore(db, "insert into public.tessere (targa) values ('AB123CD')"))?.code).toBe("42501");
      expect(
        (await errore(db, "insert into public.registro_attivita (utente_id, azione) values ($1, 'prova')", [titolare]))
          ?.code,
      ).toBe("42501");
    });
  });

  it("con la sola password non può annullare righe o premi", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal1" }, async () => {
      expect((await errore(db, "select public.annulla_rifornimento(1, 'prova')"))?.code).toBe("42501");
      expect((await errore(db, "select public.annulla_bonus(1, 'prova')"))?.code).toBe("42501");
    });
  });

  it("dopo il codice (aal2) torna ad avere tutti i poteri", async () => {
    await come(db, { tipo: "utente", id: titolare, aal: "aal2" }, async () => {
      const { rows } = await db.query("select public.e_titolare() as t, public.e_personale() as p");
      expect(rows[0]).toEqual({ t: true, p: true });
    });
  });

  it("i dipendenti non cambiano: lavorano anche con la sola password", async () => {
    await come(db, { tipo: "utente", id: mario, aal: "aal1" }, async () => {
      const { rows } = await db.query("select public.e_personale() as p, public.e_titolare() as t");
      expect(rows[0]).toEqual({ p: true, t: false });
    });
  });
});
