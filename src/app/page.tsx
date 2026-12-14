import Link from "next/link";
import { Suspense } from "react";
import { richiediUtente } from "@/lib/server/utente";
import { PulsanteEsci } from "./pulsante-esci";
import { RicercaTarga } from "./ricerca-targa";
import { BONUS_EURO, SOGLIA_LITRI } from "@/lib/dominio/regole";
import { normalizzaTarga } from "@/lib/dominio/targa";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-6 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Benvenuto searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Benvenuto({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const utente = await richiediUtente();
  const { eliminata } = await searchParams;
  // Solo lettere e cifre: è una targa, non testo libero da mostrare così com'è.
  const targaEliminata = typeof eliminata === "string" ? normalizzaTarga(eliminata).slice(0, 10) : "";
  return (
    <>
      {targaEliminata && (
        <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">
          Tessera {targaEliminata} eliminata.
        </p>
      )}
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Ciao, {utente.nome}</h1>
          <p className="text-sm text-zinc-600">Campagna GPL · {BONUS_EURO} € ogni {SOGLIA_LITRI} litri</p>
        </div>
        <PulsanteEsci />
      </header>

      <section className="rounded-xl border border-zinc-200 p-4">
        <RicercaTarga />
        <p className="mt-3 text-xs text-zinc-500">
          Spazi e trattini non contano: «ab 123 cd» e «AB-123-CD» sono la stessa targa. Se la tessera non esiste
          ancora, potrai crearla.
        </p>
      </section>

      <nav className="flex flex-wrap gap-4 text-sm">
        {utente.ruolo === "titolare" && (
          <>
            <Link href="/titolare" className="font-medium underline">
              Pannello del titolare
            </Link>
            <Link href="/titolare/clienti?solo=premio" className="underline">
              Clienti da premiare
            </Link>
          </>
        )}
        <Link href="/account" className="underline">
          Cambia password
        </Link>
      </nav>
    </>
  );
}
