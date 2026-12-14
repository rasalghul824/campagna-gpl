/**
 * Ripristino da backup: genera lo script SQL da incollare nell'SQL Editor di un
 * progetto Supabase NUOVO (migrazioni già eseguite, account già ricreati con
 * gli stessi id da `npm run ripristina`).
 *
 * I dati sono inseriti così come sono nel backup (date, autori, annullamenti):
 * per questo, solo durante il ripristino, i controlli automatici delle tabelle
 * vengono sospesi e poi riattivati. Tutto avviene in una transazione: o va a
 * buon fine per intero o non cambia nulla.
 */

export const TABELLE_RIPRISTINO = [
  "profili",
  "tessere",
  "rifornimenti",
  "bonus",
  "registro_attivita",
  "tessere_eliminate", // dalla migrazione 0009: nei backup più vecchi manca (si ripristina vuota)
] as const;
export type DatiRipristino = Record<(typeof TABELLE_RIPRISTINO)[number], Record<string, unknown>[]>;

const CON_IDENTITY = new Set(["tessere", "rifornimenti", "bonus", "registro_attivita", "tessere_eliminate"]);

function etichettaSicura(testo: string): string {
  for (let i = 0; ; i++) {
    const tag = `$ripristino${i}$`;
    if (!testo.includes(tag)) return tag;
  }
}

export function sqlRipristino(dati: DatiRipristino): string {
  const righe: string[] = [
    "-- Ripristino da backup della Campagna GPL. Da eseguire su un database con le migrazioni applicate e senza dati.",
    "begin;",
    "",
    "do $$ begin",
    "  if exists (select 1 from public.tessere) or exists (select 1 from public.rifornimenti) then",
    "    raise exception 'Il database non è vuoto: il ripristino va fatto su un progetto nuovo';",
    "  end if;",
    "end $$;",
    "",
  ];
  for (const t of TABELLE_RIPRISTINO) righe.push(`alter table public.${t} disable trigger user;`);
  righe.push("");

  for (const t of TABELLE_RIPRISTINO) {
    const json = JSON.stringify(dati[t] ?? []);
    const tag = etichettaSicura(json);
    righe.push(
      `insert into public.${t}${CON_IDENTITY.has(t) ? " overriding system value" : ""}`,
      `select * from jsonb_populate_recordset(null::public.${t}, ${tag}${json}${tag}::jsonb);`,
      "",
    );
  }

  for (const t of TABELLE_RIPRISTINO) righe.push(`alter table public.${t} enable trigger user;`);
  righe.push("");
  // I prossimi numeri progressivi ripartono dopo l'ultimo ripristinato.
  for (const t of TABELLE_RIPRISTINO) {
    if (CON_IDENTITY.has(t)) {
      righe.push(
        `select setval(pg_get_serial_sequence('public.${t}', 'id'), coalesce((select max(id) from public.${t}), 0) + 1, false);`,
      );
    }
  }
  righe.push("", "commit;", "");
  return righe.join("\n");
}
