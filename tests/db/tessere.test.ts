import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, creaUtente, errore, preparaDatabase } from "./aiuti";
import { calcolaSaldo } from "@/lib/dominio/saldo";
import { LITRI_MASSIMI_RIGA, SOGLIA_LITRI } from "@/lib/dominio/regole";

let db: Client;
let titolare: string;
let mario: string;
let ex: string;

const OGGI = "current_date"; // il test gira in UTC: la data italiana coincide o è un giorno dopo

/** Crea una tessera come amministratore (fuori dalle regole) e ne restituisce l'id. */
async function tessera(targa: string, creataDa: string): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    "insert into public.tessere (targa, creata_da) values ($1, $2) returning id",
    [targa, creataDa],
  );
  return Number(rows[0].id);
}

async function rifornimento(tesseraId: number, riga: number, litri: number, da = mario) {
  await db.query(
    `insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, $2, ${OGGI} - 1, $3, $4)`,
    [tesseraId, riga, litri, da],
  );
}

/** Più righe da 100 litri (una singola riga non può superare 150). */
async function righeDa100(tesseraId: number, quante: number, primaRiga = 1) {
  for (let i = 0; i < quante; i++) await rifornimento(tesseraId, primaRiga + i, 100);
}

async function riepilogo(tesseraId: number) {
  const { rows } = await db.query("select * from public.calcola_riepilogo($1)", [tesseraId]);
  const r = rows[0];
  return {
    litriTotali: Number(r.litri_totali),
    bonusDati: r.bonus_dati,
    litriDisponibili: Number(r.litri_disponibili),
    litriMancanti: Number(r.litri_mancanti),
    dirittoBonus: r.diritto_bonus,
  };
}

beforeAll(async () => {
  db = await preparaDatabase("test_tessere");
  titolare = await creaUtente(db, { email: "t@test.it", nome: "Titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { email: "m@test.it", nome: "Mario" });
  ex = await creaUtente(db, { email: "ex@test.it", nome: "Ex", attivo: false });
});

afterAll(async () => {
  await db?.end();
});

describe("regole uguali tra app e database", () => {
  it("soglia (500 L, dopo la migrazione 0004) e litri massimi coincidono", async () => {
    const { rows } = await db.query("select public.soglia_litri() s, public.litri_massimi_riga() m");
    expect(Number(rows[0].s)).toBe(SOGLIA_LITRI);
    expect(Number(rows[0].m)).toBe(LITRI_MASSIMI_RIGA);
  });
});

describe("tessere", () => {
  it("il personale crea una tessera; autore e data li decide il database", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query(
        "insert into public.tessere (targa) values ('AA111AA') returning creata_da",
      );
      expect(rows[0].creata_da).toBe(mario);
      const e = await errore(db, "insert into public.tessere (targa, creata_da) values ('AA222AA', $1)", [titolare]);
      expect(e?.code).toBe("42501");
    });
  });

  it("una targa ha una sola tessera", async () => {
    await tessera("BB111BB", mario);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(db, "insert into public.tessere (targa) values ('BB111BB')");
      expect(e?.code).toBe("23505"); // duplicato
    });
  });

  it("rifiuta targhe non normalizzate", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      for (const t of ["bb111bb", "BB 111 BB", "BB-111-BB", "X1", ""]) {
        expect(await errore(db, "insert into public.tessere (targa) values ($1)", [t]), t).not.toBeNull();
      }
    });
  });

  it("anonimi e account disattivati non vedono né creano tessere", async () => {
    await come(db, { tipo: "anonimo" }, async () => {
      expect((await errore(db, "select * from public.tessere"))?.code).toBe("42501");
      expect((await errore(db, "select * from public.riepilogo_tessere"))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: ex }, async () => {
      expect((await db.query("select * from public.tessere")).rows).toHaveLength(0);
      expect((await db.query("select * from public.riepilogo_tessere")).rows).toHaveLength(0);
      expect((await errore(db, "insert into public.tessere (targa) values ('CC111CC')"))?.code).toBe("42501");
    });
  });

  it("solo il titolare disattiva una tessera; la targa non cambia mai; non si cancella", async () => {
    const id = await tessera("DD111DD", mario);
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await db.query("update public.tessere set attiva = false where id = $1", [id])).rowCount).toBe(0);
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await db.query("update public.tessere set attiva = false where id = $1", [id])).rowCount).toBe(1);
      expect((await errore(db, "update public.tessere set targa = 'ZZ999ZZ' where id = $1", [id]))?.code).toBe(
        "42501",
      );
      expect((await errore(db, "delete from public.tessere where id = $1", [id]))?.code).toBe("42501");
    });
    await come(db, { tipo: "servizio" }, async () => {
      expect((await errore(db, "delete from public.tessere where id = $1", [id]))?.code).toBe("42501");
    });
  });
});

describe("rifornimenti", () => {
  let id: number;
  beforeAll(async () => {
    id = await tessera("EE111EE", mario);
  });

  it("il personale aggiunge righe a proprio nome", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await db.query(
        `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 1, ${OGGI}, 45.5) returning inserito_da, origine`,
        [id],
      );
      expect(rows[0]).toEqual({ inserito_da: mario, origine: "manuale" });
      const e = await errore(
        db,
        `insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, 2, ${OGGI}, 40, $2)`,
        [id, titolare],
      );
      expect(e?.code).toBe("42501");
    });
  });

  it("la stessa riga non si registra due volte", async () => {
    await rifornimento(id, 10, 40);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(
        db,
        `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 10, ${OGGI}, 40)`,
        [id],
      );
      expect(e?.code).toBe("23505");
      // Su un foglio nuovo la riga 10 è un'altra riga.
      expect(
        await errore(
          db,
          `insert into public.rifornimenti (tessera_id, foglio, riga, data, litri) values ($1, 2, 10, ${OGGI}, 40)`,
          [id],
        ),
      ).toBeNull();
    });
  });

  it("rifiuta litri a zero, negativi, oltre il massimo o con più di due decimali", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      for (const litri of ["0", "-5", "150.01", "1000"]) {
        const e = await errore(
          db,
          `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 50, ${OGGI}, $2)`,
          [id, litri],
        );
        expect(e, litri).not.toBeNull();
      }
      const { rows } = await db.query(
        `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 51, ${OGGI}, 40.555) returning litri`,
        [id],
      );
      expect(rows[0].litri).toBe("40.56"); // arrotondato a due decimali
    });
  });

  it("rifiuta date future o troppo vecchie", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(
        (await errore(db, `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 60, ${OGGI} + 2, 40)`, [id]))
          ?.code,
      ).toBe("22023");
      expect(
        (await errore(db, `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 61, ${OGGI} - 400, 40)`, [id]))
          ?.code,
      ).toBe("22023");
    });
  });

  it("non si aggiungono righe a una tessera disattivata", async () => {
    const chiusa = await tessera("FF111FF", mario);
    await db.query("update public.tessere set attiva = false where id = $1", [chiusa]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(
        db,
        `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 1, ${OGGI}, 40)`,
        [chiusa],
      );
      expect(e?.code).toBe("22023");
    });
  });

  it("nessuno modifica o cancella una riga, nemmeno il titolare o la chiave segreta", async () => {
    for (const chi of [
      { tipo: "utente" as const, id: mario },
      { tipo: "utente" as const, id: titolare },
      { tipo: "servizio" as const },
    ]) {
      await come(db, chi, async () => {
        expect(await errore(db, "update public.rifornimenti set litri = 1 where tessera_id = $1", [id])).not.toBeNull();
        expect(await errore(db, "delete from public.rifornimenti where tessera_id = $1", [id])).not.toBeNull();
      });
    }
  });
});

describe("annullamento", () => {
  let id: number;
  let rigaId: number;
  beforeAll(async () => {
    id = await tessera("GG111GG", mario);
    await rifornimento(id, 1, 100);
    await rifornimento(id, 2, 80);
    const { rows } = await db.query("select id from public.rifornimenti where tessera_id = $1 and riga = 2", [id]);
    rigaId = Number(rows[0].id);
  });

  it("un dipendente non può annullare", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "select public.annulla_rifornimento($1, 'errore')", [rigaId]))?.code).toBe("42501");
    });
  });

  it("il titolare annulla con motivo: la riga resta ma non conta, e si può reinserire giusta", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await errore(db, "select public.annulla_rifornimento($1, '  ')", [rigaId]))).not.toBeNull();
      await db.query("select public.annulla_rifornimento($1, 'letto 80 invece di 30')", [rigaId]);
      expect((await riepilogo(id)).litriTotali).toBe(100);
      // Seconda volta: rifiutato.
      expect(await errore(db, "select public.annulla_rifornimento($1, 'di nuovo')", [rigaId])).not.toBeNull();
      // La riga 2 corretta si può ora inserire.
      await db.query(
        `insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 2, ${OGGI}, 30)`,
        [id],
      );
      expect((await riepilogo(id)).litriTotali).toBe(130);
      // E l'annullamento è nel registro.
      const { rows } = await db.query(
        "select azione, dettagli->>'motivo' as motivo from public.registro_attivita where azione = 'annulla_rifornimento'",
      );
      expect(rows).toContainEqual({ azione: "annulla_rifornimento", motivo: "letto 80 invece di 30" });
    });
  });
});

describe("bonus", () => {
  it("il premio azzera i litri raccolti (calcolati dal database, non falsificabili)", async () => {
    const id = await tessera("HH111HH", mario);
    await righeDa100(id, 6);
    await rifornimento(id, 7, 50);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(db, "insert into public.bonus (tessera_id, litri_al_momento) values ($1, 9999)", [id]);
      expect(e?.code).toBe("42501");
      const { rows } = await db.query(
        "insert into public.bonus (tessera_id) values ($1) returning litri_al_momento, dato_da",
        [id],
      );
      expect(rows[0]).toEqual({ litri_al_momento: "650.00", dato_da: mario });
      // Dopo il premio si riparte da zero: i 150 litri oltre i 500 non passano al giro dopo.
      expect(await riepilogo(id)).toEqual({
        litriTotali: 650,
        bonusDati: 1,
        litriDisponibili: 0,
        litriMancanti: 500,
        dirittoBonus: false,
      });
      await db.query(
        "insert into public.rifornimenti (tessera_id, riga, data, litri) values ($1, 8, current_date, 40)",
        [id],
      );
      expect(await riepilogo(id)).toMatchObject({ litriTotali: 690, litriDisponibili: 40, litriMancanti: 460 });
    });
  });

  it("annullare il premio restituisce i litri azzerati", async () => {
    const id = await tessera("HJ111HJ", mario);
    await righeDa100(id, 5);
    const { rows } = await db.query<{ id: string }>(
      "insert into public.bonus (tessera_id, dato_da) values ($1, $2) returning id",
      [id, mario],
    );
    expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 0, dirittoBonus: false });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("select public.annulla_bonus($1, 'dato per errore')", [rows[0].id]);
      expect(await riepilogo(id)).toMatchObject({ bonusDati: 0, litriDisponibili: 500, dirittoBonus: true });
    });
  });

  it("un bonus non si modifica né si cancella; solo il titolare lo annulla", async () => {
    const id = await tessera("II111II", mario);
    await righeDa100(id, 6);
    const { rows } = await db.query<{ id: string }>(
      "insert into public.bonus (tessera_id, dato_da) values ($1, $2) returning id",
      [id, mario],
    );
    const bonusId = rows[0].id;
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(await errore(db, "delete from public.bonus where id = $1", [bonusId])).not.toBeNull();
      expect((await errore(db, "select public.annulla_bonus($1, 'sbagliato')", [bonusId]))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("select public.annulla_bonus($1, 'segnato due volte')", [bonusId]);
      expect((await riepilogo(id)).bonusDati).toBe(0);
    });
  });
});

describe("il calcolo del database e quello dell'app coincidono", () => {
  it("su 40 tessere con righe, annullamenti e bonus casuali", async () => {
    let seme = 42;
    const caso = () => {
      seme = (seme * 1103515245 + 12345) % 2 ** 31;
      return seme / 2 ** 31;
    };

    for (let n = 0; n < 40; n++) {
      const id = await tessera(`ZZ${String(n).padStart(3, "0")}ZZ`, mario);
      const righe: { litri: number; annullato: boolean }[] = [];
      const quante = Math.floor(caso() * 30);
      for (let r = 1; r <= quante; r++) {
        const litri = Math.round((5 + caso() * 70) * 100) / 100;
        const annullato = caso() < 0.1;
        await db.query(
          `insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da, annullato_il, annullato_da, motivo_annullamento)
           values ($1, $2, current_date - 1, $3, $4, null, null, null)`,
          [id, r, litri, mario],
        );
        if (annullato) {
          await db.query(
            "update public.rifornimenti set annullato_il = now(), annullato_da = $1, motivo_annullamento = 'test' where tessera_id = $2 and riga = $3",
            [titolare, id, r],
          );
        }
        righe.push({ litri, annullato });
      }
      const nBonus = Math.floor(caso() * 4);
      const bonus: { litriAlMomento: number; annullato: boolean }[] = [];
      for (let b = 0; b < nBonus; b++) {
        // Un premio con 0 litri da azzerare è rifiutato (Fase 5): lo si registra solo se ci sono litri.
        if (calcolaSaldo(righe, bonus).litriDisponibili <= 0) break;
        const r = await db.query<{ l: string }>(
          "insert into public.bonus (tessera_id, dato_da) values ($1, $2) returning litri_al_momento as l",
          [id, mario],
        );
        bonus.push({ litriAlMomento: Number(r.rows[0].l), annullato: caso() < 0.2 });
        if (bonus[bonus.length - 1].annullato) {
          await db.query(
            "update public.bonus set annullato_il = now(), annullato_da = $1, motivo_annullamento = 'test' where id = (select max(id) from public.bonus where tessera_id = $2)",
            [titolare, id],
          );
        }
        // Tra un premio e l'altro, qualche riga in più.
        const extra = Math.floor(caso() * 5);
        for (let k = 0; k < extra; k++) {
          const litri = Math.round((5 + caso() * 70) * 100) / 100;
          const riga = 100 - b * 10 - k;
          await db.query(
            "insert into public.rifornimenti (tessera_id, riga, data, litri, inserito_da) values ($1, $2, current_date - 1, $3, $4)",
            [id, riga, litri, mario],
          );
          righe.push({ litri, annullato: false });
        }
      }

      const app = calcolaSaldo(righe, bonus);
      const database = await riepilogo(id);
      expect(database, `tessera ${n}`).toEqual({
        litriTotali: app.litriTotali,
        bonusDati: app.bonusDati,
        litriDisponibili: app.litriDisponibili,
        litriMancanti: app.litriMancanti,
        dirittoBonus: app.dirittoBonus,
      });
    }
  });
});

describe("controllo generale", () => {
  it("tutte le tabelle hanno RLS attivo e anon non ha permessi", async () => {
    const senzaRls = await db.query(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(senzaRls.rows).toEqual([]);
    const anon = await db.query(
      "select table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'",
    );
    expect(anon.rows).toEqual([]);
  });

  it("anon non può eseguire nessuna funzione del progetto", async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
         and p.proname in ('annulla_rifornimento','annulla_bonus','calcola_riepilogo','e_personale','e_titolare','ruolo_corrente')`,
    );
    expect(rows).toEqual([]);
  });
});
