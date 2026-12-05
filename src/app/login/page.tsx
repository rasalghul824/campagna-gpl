import type { Metadata } from "next";
import { Suspense } from "react";
import { ModuloAccesso } from "./modulo-accesso";
import { GiaCollegato } from "./gia-collegato";

export const metadata: Metadata = { title: "Accesso · Campagna GPL" };

export default function PaginaAccesso() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold">Campagna GPL</h1>
        <p className="text-sm text-zinc-600">Registro rifornimenti. Accesso riservato al personale.</p>
      </div>
      <Suspense fallback={null}>
        <GiaCollegato />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <ModuloAccesso />
      </Suspense>
    </main>
  );
}
