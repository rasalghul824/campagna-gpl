import Link from "next/link";
import { Suspense } from "react";
import { richiediUtente } from "@/lib/server/utente";
import { ModuloPassword } from "./modulo-password";

export default function PaginaAccount() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col gap-6 px-6 py-8">
      <Link href="/" className="text-sm underline">
        ← Torna alla home
      </Link>
      <h1 className="text-2xl font-semibold">Il tuo account</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Contenuto />
      </Suspense>
    </main>
  );
}

async function Contenuto() {
  const utente = await richiediUtente();
  return (
    <>
      <p className="text-sm text-zinc-600">
        {utente.nome} · {utente.ruolo}
      </p>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Cambia password</h2>
        <ModuloPassword />
      </section>
    </>
  );
}
