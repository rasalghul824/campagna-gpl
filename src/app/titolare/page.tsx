import Link from "next/link";
import { Suspense } from "react";
import { richiediTitolare } from "@/lib/server/utente";
import { creaClientServer } from "@/lib/server/supabase";
import { conteggioRifornimenti, elencoClienti, elencoPremi } from "@/lib/server/tessere";
import { ordinaClienti, statisticheCampagna } from "@/lib/dominio/ricerca";
import { AttivaAccount } from "./attiva-account";

export default function PaginaTitolare() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <Link href="/" className="text-sm underline">
        ← Torna alla home
      </Link>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Pannello />
      </Suspense>
    </main>
  );
}

const ETICHETTE: Record<string, string> = {
  accesso: "accesso",
  uscita: "uscita",
  crea_tessera: "nuova tessera",
  aggiungi_righe: "righe aggiunte",
  lettura_foto: "foto letta",
  riga_diversa_su_foto: "⚠ riga registrata diversa sulla scheda",
  annulla_rifornimento: "riga annullata",
  annulla_bonus: "premio annullato",
  premio_dato: "premio dato",
  modifica_personale: "personale modificato",
  cambio_password: "password cambiata",
  correggi_tessera: "tessera corretta",
  elimina_tessera: "✕ tessera eliminata",
};

type Dettagli = { targa?: unknown; motivo?: unknown; prima?: { targa?: unknown } };

/** Testo aggiuntivo per correzioni ed eliminazioni: targa precedente e motivo. */
function spiegazione(azione: string, d: Dettagli | null): string {
  if (!d || (azione !== "correggi_tessera" && azione !== "elimina_tessera")) return "";
  const prima = azione === "correggi_tessera" && typeof d.prima?.targa === "string" && d.prima.targa !== d.targa
    ? ` (era ${d.prima.targa})`
    : "";
  return `${prima}${typeof d.motivo === "string" ? ` · «${d.motivo}»` : ""}`;
}

const formatoData = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const numero = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });

async function Pannello() {
  const supabase = await creaClientServer();

  // Le regole del database permettono queste letture complete solo al titolare;
  // si fanno insieme al controllo dell'utente per non aspettarle una dopo l'altra.
  const letture = Promise.all([
    supabase.from("profili").select("id, nome, ruolo, attivo").order("nome"),
    supabase
      .from("registro_attivita")
      .select("id, utente_id, azione, dettagli, creato_il")
      .order("creato_il", { ascending: false })
      .limit(40),
    elencoClienti(),
    elencoPremi(),
    conteggioRifornimenti(),
    // Se la migrazione 0009 manca, la tabella non c'è: si mostra semplicemente un elenco vuoto.
    supabase
      .from("tessere_eliminate")
      .select("id, targa, motivo, eliminata_da, eliminata_il, dati")
      .order("eliminata_il", { ascending: false })
      .limit(20),
  ]);
  letture.catch(() => {}); // gestito sotto, dopo il controllo del ruolo
  const titolare = await richiediTitolare();
  const [{ data: profili }, { data: eventi }, clienti, premi, conteggio, { data: eliminate }] = await letture;

  const nomi = new Map((profili ?? []).map((p) => [p.id, p.nome]));
  const s = statisticheCampagna(clienti, premi);
  const fedeli = ordinaClienti(
    clienti.map((c) => ({ ...c, rifornimenti: conteggio.get(c.id) ?? 0 })).filter((c) => c.rifornimenti > 0),
    "rifornimenti",
  ).slice(0, 5);

  const riquadri: [string, string, boolean?][] = [
    ["Tessere", `${s.tessereAttive}${s.tessere !== s.tessereAttive ? ` / ${s.tessere}` : ""}`],
    ["Litri registrati", `${numero.format(s.litriTotali)} L`],
    ["Premi dati", `${s.premiDati} · ${s.euroErogati} €`],
    ["Da premiare ora", String(s.clientiConDiritto), s.clientiConDiritto > 0],
    ["Premi sotto soglia", String(s.premiSottoSoglia), s.premiSottoSoglia > 0],
    ["Premi annullati", String(s.premiAnnullati)],
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold">Pannello del titolare</h1>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {riquadri.map(([titolo, valore, evidenzia]) => (
          <div key={titolo} className={`rounded-xl border p-3 ${evidenzia ? "border-amber-400 bg-amber-50" : "border-zinc-200"}`}>
            <p className="text-xs text-zinc-500">{titolo}</p>
            <p className="text-xl font-semibold">{valore}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap gap-3 text-sm">
        <Link href="/titolare/clienti" className="rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white">
          Elenco clienti
        </Link>
        <a href="/titolare/export/clienti" download className="rounded-lg border border-zinc-300 px-4 py-2">
          Scarica clienti (Excel)
        </a>
        <a href="/titolare/export/rifornimenti" download className="rounded-lg border border-zinc-300 px-4 py-2">
          Scarica rifornimenti
        </a>
        <a href="/titolare/export/premi" download className="rounded-lg border border-zinc-300 px-4 py-2">
          Scarica premi
        </a>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-medium">Clienti più fedeli</h2>
          <Link href="/titolare/clienti?ordine=rifornimenti" className="text-sm underline">
            Classifica completa
          </Link>
        </div>
        {fedeli.length === 0 ? (
          <p className="text-sm text-zinc-600">Nessun rifornimento registrato.</p>
        ) : (
          <ol className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {fedeli.map((c, i) => (
              <li key={c.id}>
                <Link href={`/tessera/${c.targa}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-zinc-50">
                  <span>
                    <span className="mr-2 text-zinc-500">{i + 1}.</span>
                    <span className="font-mono text-base tracking-wider">{c.targa}</span>
                    {!c.attiva && <span className="ml-2 text-xs text-zinc-500">disattivata</span>}
                  </span>
                  <span className="text-right">
                    <span className="font-semibold">{c.rifornimenti}</span> {c.rifornimenti === 1 ? "rifornimento" : "rifornimenti"}
                    <span className="block text-xs text-zinc-500">{numero.format(c.litriTotali)} L in totale</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Personale</h2>
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {(profili ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>
                {p.nome}
                <span className="ml-2 text-zinc-500">
                  {p.ruolo}
                  {!p.attivo && " · disattivato"}
                </span>
              </span>
              {p.id !== titolare.id && <AttivaAccount id={p.id} nome={p.nome} attivo={p.attivo} />}
            </li>
          ))}
        </ul>
        <p className="text-xs text-zinc-500">Nuovi account: npm run crea-utente (vedi docs/INSTALLAZIONE.md).</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Ultime attività</h2>
        {(eventi ?? []).length === 0 ? (
          <p className="text-sm text-zinc-600">Nessuna attività registrata.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {(eventi ?? []).map((e) => (
              <li key={e.id} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <span className={e.azione === "riga_diversa_su_foto" ? "font-medium text-red-700" : ""}>
                  {nomi.get(e.utente_id) ?? "?"} · {ETICHETTE[e.azione] ?? e.azione}
                  {typeof e.dettagli?.targa === "string" &&
                    (e.azione === "elimina_tessera" ? (
                      <span className="ml-1 font-mono">{e.dettagli.targa}</span>
                    ) : (
                      <Link href={`/tessera/${e.dettagli.targa}`} className="ml-1 underline">
                        {e.dettagli.targa}
                      </Link>
                    ))}
                  <span className="text-zinc-600">{spiegazione(e.azione, e.dettagli)}</span>
                </span>
                <time className="shrink-0 text-zinc-600">{formatoData.format(new Date(e.creato_il))}</time>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(eliminate ?? []).length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Tessere eliminate</h2>
          <p className="text-xs text-zinc-500">
            Copia di quello che c&apos;era sulla tessera quando è stata eliminata (ultime 20). Non si può modificare.
          </p>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm">
            {(eliminate ?? []).map((t) => {
              const righe = (t.dati?.rifornimenti ?? []) as { litri: number; annullato_il: string | null }[];
              const valide = righe.filter((r) => r.annullato_il === null);
              const litri = valide.reduce((somma, r) => somma + Number(r.litri), 0);
              const premi = ((t.dati?.bonus ?? []) as unknown[]).length;
              return (
                <li key={t.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                  <span>
                    <span className="font-mono font-medium">{t.targa}</span> · {nomi.get(t.eliminata_da) ?? "?"} · «{t.motivo}»
                    <span className="block text-xs text-zinc-500">
                      {valide.length} righe valide ({numero.format(litri)} L) · {premi} premi
                    </span>
                  </span>
                  <time className="shrink-0 text-zinc-600">{formatoData.format(new Date(t.eliminata_il))}</time>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
