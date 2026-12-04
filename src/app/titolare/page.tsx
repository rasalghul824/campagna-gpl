import Link from "next/link";
import { Suspense } from "react";
import { richiediTitolare } from "@/lib/server/utente";
import { creaClientServer } from "@/lib/server/supabase";
import { elencoClienti, elencoPremi } from "@/lib/server/tessere";
import { statisticheCampagna } from "@/lib/dominio/ricerca";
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
};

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
  ]);
  letture.catch(() => {}); // gestito sotto, dopo il controllo del ruolo
  const titolare = await richiediTitolare();
  const [{ data: profili }, { data: eventi }, clienti, premi] = await letture;

  const nomi = new Map((profili ?? []).map((p) => [p.id, p.nome]));
  const s = statisticheCampagna(clienti, premi);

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
                  {typeof e.dettagli?.targa === "string" && (
                    <Link href={`/tessera/${e.dettagli.targa}`} className="ml-1 underline">
                      {e.dettagli.targa}
                    </Link>
                  )}
                </span>
                <time className="shrink-0 text-zinc-600">{formatoData.format(new Date(e.creato_il))}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
