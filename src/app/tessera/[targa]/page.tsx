import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { controllaTarga } from "@/lib/dominio/targa";
import { calcolaSaldo } from "@/lib/dominio/saldo";
import { prossimaRiga } from "@/lib/dominio/inserimento";
import { oggiItalia } from "@/lib/dominio/rifornimento";
import { BONUS_EURO, SOGLIA_LITRI } from "@/lib/dominio/regole";
import { richiediUtente } from "@/lib/server/utente";
import { bonusTessera, riepilogoPerTarga, righeTessera } from "@/lib/server/tessere";
import { InserimentoTessera } from "./inserimento-tessera";
import { PulsantePremio } from "./pulsante-premio";
import { AnnullaVoce } from "./annulla-voce";
import { NuovaTessera } from "./nuova-tessera";
import { GestioneTessera } from "./gestione-tessera";
import { puoModificareTessera } from "@/lib/dominio/correzione";

const litri = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });
const data = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dataOra = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });

export default function PaginaTessera({ params }: PageProps<"/tessera/[targa]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-4 py-6">
      <Link href="/" className="text-sm underline">
        ← Nuova ricerca
      </Link>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Contenuto params={params} />
      </Suspense>
    </main>
  );
}

async function Contenuto({ params }: { params: Promise<{ targa: string }> }) {
  const { targa: grezza } = await params;
  const esito = controllaTarga(decodeURIComponent(grezza));
  if (!esito.valida) notFound();
  if (esito.targa !== grezza) redirect(`/tessera/${esito.targa}`);

  // Utente e dati della tessera letti tutti insieme (il database applica comunque le sue regole:
  // senza un utente valido non restituisce nulla, e la pagina rimanda al login).
  // Il riepilogo si legge mentre si controlla l'utente, invece che dopo: ogni attesa
  // verso il database costa tempo. Il database applica comunque le sue regole.
  const lettura = riepilogoPerTarga(esito.targa);
  lettura.catch(() => {}); // l'eventuale errore si gestisce sotto, dopo il controllo dell'utente
  // Prima il controllo dell'utente: se non è valido si va al login, qualunque cosa abbia risposto la lettura.
  const utente = await richiediUtente();
  const tessera = await lettura;
  if (!tessera) return <NuovaTessera targa={esito.targa} avviso={esito.avviso} />;

  const [righe, bonus] = await Promise.all([righeTessera(tessera.id), bonusTessera(tessera.id)]);
  // Il calcolo dell'app deve coincidere con quello del database: se no, lo segnaliamo.
  const saldo = calcolaSaldo(righe, bonus);
  const coincide =
    saldo.litriTotali === tessera.litriTotali &&
    saldo.litriDisponibili === tessera.litriDisponibili &&
    saldo.dirittoBonus === tessera.dirittoBonus;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-mono text-3xl font-semibold tracking-wider">{tessera.targa}</h1>
        <p className="text-sm text-zinc-600">
          {tessera.numero ? `Tessera n° ${tessera.numero}` : "Tessera senza numero"}
          {!tessera.attiva && " · disattivata"}
        </p>
        {tessera.nota && <p className="text-sm text-zinc-700">Nota: {tessera.nota}</p>}
      </header>

      {puoModificareTessera(utente.ruolo, righe.length, bonus.length) ? (
        <GestioneTessera
          key={`${tessera.numero}-${tessera.nota}`}
          tesseraId={tessera.id}
          targa={tessera.targa}
          numero={tessera.numero}
          nota={tessera.nota}
          righe={righe.length}
          premi={bonus.length}
        />
      ) : (
        <p className="text-xs text-zinc-500">Targa sbagliata? Ora che la tessera ha delle righe può correggerla solo il titolare.</p>
      )}

      <section className="grid grid-cols-2 gap-3">
        <div className={`rounded-xl border p-4 ${tessera.dirittoBonus ? "border-green-400 bg-green-50" : "border-zinc-200"}`}>
          <p className="text-xs text-zinc-500">Litri raccolti {tessera.bonusDati > 0 ? "dall'ultimo premio" : ""}</p>
          <p className="text-3xl font-semibold">{litri.format(tessera.litriDisponibili)} L</p>
          <p className="text-sm text-zinc-600">
            {tessera.dirittoBonus
              ? `Ha diritto al premio di ${BONUS_EURO} €`
              : `Mancano ${litri.format(tessera.litriMancanti)} L a ${SOGLIA_LITRI}`}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500">Premi da {BONUS_EURO} € ricevuti</p>
          <p className="text-3xl font-semibold">{tessera.bonusDati}</p>
          <p className="text-sm text-zinc-600">{litri.format(tessera.litriTotali)} L in tutto</p>
        </div>
      </section>

      {tessera.attiva && (
        <PulsantePremio key={`${tessera.id}-${tessera.bonusDati}`} tesseraId={tessera.id} litriDisponibili={tessera.litriDisponibili} />
      )}
      {saldo.anomalia && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Attenzione: {saldo.anomalia}.</p>
      )}
      {!coincide && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
          Il calcolo dell&apos;app e quello del database non coincidono: avvisa il titolare.
        </p>
      )}

      {tessera.attiva ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Aggiungi rifornimenti</h2>
          <InserimentoTessera
            key={tessera.id}
            tesseraId={tessera.id}
            proposta={prossimaRiga(righe)}
            oggi={oggiItalia()}
            esistenti={righe.map((r) => ({ foglio: r.foglio, riga: r.riga, data: r.data, litri: r.litri, annullato: r.annullato }))}
          />
        </section>
      ) : (
        <p className="text-sm text-zinc-600">Tessera disattivata: non si possono aggiungere righe.</p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Rifornimenti registrati ({righe.filter((r) => !r.annullato).length})</h2>
        {righe.length === 0 ? (
          <p className="text-sm text-zinc-600">Ancora nessuna riga.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm">
            {righe.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2 ${r.annullato ? "text-zinc-400" : ""}`}>
                <span>
                  F{r.foglio} · riga {r.riga} · {data.format(new Date(`${r.data}T00:00:00Z`))}
                  {r.origine === "foto" && <span className="ml-1 text-xs text-blue-700">📷</span>}
                  {r.annullato && <span className="block text-xs">Annullata: {r.motivoAnnullamento}</span>}
                  {!r.annullato && utente.ruolo === "titolare" && <AnnullaVoce tipo="riga" id={r.id} />}
                </span>
                <span className="text-right">
                  <span className={`font-medium ${r.annullato ? "line-through" : ""}`}>{litri.format(r.litri)} L</span>
                  <span className="block text-xs text-zinc-500">
                    {r.inseritoDa === utente.id ? "tu" : "collega"} · {dataOra.format(new Date(r.inseritoIl))}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {bonus.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Premi registrati</h2>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-sm">
            {bonus.map((b) => (
              <li key={b.id} className={`flex flex-wrap justify-between gap-2 px-4 py-2 ${b.annullato ? "text-zinc-400" : ""}`}>
                <span className={b.annullato ? "line-through" : ""}>
                  {dataOra.format(new Date(b.datoIl))} · {b.datoDa === utente.id ? "tu" : "collega"}
                </span>
                <span className={b.litriAlMomento < SOGLIA_LITRI && !b.annullato ? "text-amber-700" : ""}>
                  {litri.format(b.litriAlMomento)} L azzerati
                  {b.litriAlMomento < SOGLIA_LITRI && !b.annullato && " (sotto soglia)"}
                </span>
                {b.annullato && <span className="w-full text-xs">Annullato</span>}
                {!b.annullato && utente.ruolo === "titolare" && <AnnullaVoce tipo="premio" id={b.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
