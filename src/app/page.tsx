import Link from "next/link";
import { Suspense } from "react";
import { richiediUtente } from "@/lib/server/utente";
import { PulsanteEsci } from "./pulsante-esci";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-6 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Benvenuto />
      </Suspense>
    </main>
  );
}

async function Benvenuto() {
  const utente = await richiediUtente();
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Ciao, {utente.nome}</h1>
          <p className="text-sm text-zinc-600">
            Ruolo: {utente.ruolo === "titolare" ? "titolare" : "dipendente"}
          </p>
        </div>
        <PulsanteEsci />
      </header>

      <section className="rounded-xl border border-zinc-200 p-4">
        <p className="text-sm text-zinc-700">
          Qui arriveranno la ricerca per targa e il caricamento delle tessere (fasi successive).
        </p>
      </section>

      {utente.ruolo === "titolare" && (
        <Link href="/titolare" className="text-sm font-medium underline">
          Pannello del titolare
        </Link>
      )}
    </>
  );
}
