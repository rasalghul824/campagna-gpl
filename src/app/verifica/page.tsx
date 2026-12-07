import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PERCORSO_SESSIONE, PERCORSO_USCITA } from "@/lib/instradamento";
import { creaClientServer } from "@/lib/server/supabase";
import { statoAccesso } from "@/lib/server/utente";
import { PulsanteEsci } from "@/app/pulsante-esci";
import { ModuloCodice, ConfiguraVerifica } from "./moduli";

export const metadata: Metadata = { title: "Verifica · Campagna GPL" };

export default function PaginaVerifica() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Verifica in due passaggi</h1>
        <p className="text-sm text-zinc-600">Richiesta per l&apos;account del titolare.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Contenuto />
      </Suspense>
    </main>
  );
}

async function Contenuto() {
  const s = await statoAccesso();
  if (s.stato === "anonimo") redirect("/login");
  if (s.stato === "inattivo") redirect(`${PERCORSO_USCITA}?motivo=inattivita`);
  if (s.stato === "da-rinnovare") redirect(PERCORSO_SESSIONE);
  if (s.stato === "non-abilitato") redirect(PERCORSO_USCITA);
  if (s.stato === "ok") redirect("/");

  const supabase = await creaClientServer();
  const { data } = await supabase.auth.mfa.listFactors();
  const configurata = Boolean(data?.totp.some((f) => f.status === "verified"));

  return (
    <>
      {configurata ? <ModuloCodice /> : <ConfiguraVerifica />}
      <div className="flex justify-end">
        <PulsanteEsci />
      </div>
    </>
  );
}
