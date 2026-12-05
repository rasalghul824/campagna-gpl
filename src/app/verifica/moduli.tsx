"use client";

import { useActionState, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
  confermaConfigurazione,
  iniziaConfigurazione,
  verificaCodice,
  type NuovaConfigurazione,
  type StatoVerifica,
} from "./azioni";

const iniziale: StatoVerifica = { errore: null };

function CampoCodice() {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">Codice a 6 cifre</span>
      <input
        name="codice"
        required
        inputMode="numeric"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        autoComplete="one-time-code"
        autoFocus
        className="rounded-lg border border-zinc-300 px-3 py-3 text-center text-2xl tracking-widest"
      />
    </label>
  );
}

function Errore({ testo }: { testo: string | null }) {
  if (!testo) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      {testo}
    </p>
  );
}

/** Accesso normale: il titolare ha già collegato l'app e inserisce il codice. */
export function ModuloCodice() {
  const da = useSearchParams().get("da") ?? "/";
  const [stato, azione, inCorso] = useActionState(verificaCodice, iniziale);
  return (
    <form action={azione} className="flex flex-col gap-4">
      <p className="text-sm text-zinc-700">Apri l&apos;app di autenticazione sul telefono e inserisci il codice di Campagna GPL.</p>
      <input type="hidden" name="da" value={da} />
      <CampoCodice />
      <Errore testo={stato.errore} />
      <button
        type="submit"
        disabled={inCorso}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-50"
      >
        {inCorso ? "Verifica in corso…" : "Conferma"}
      </button>
    </form>
  );
}

/** Prima volta: si collega l'app di autenticazione inquadrando il QR. */
export function ConfiguraVerifica() {
  const da = useSearchParams().get("da") ?? "/";
  const [nuova, setNuova] = useState<NuovaConfigurazione | null>(null);
  const [preparazione, avvia] = useTransition();
  const [stato, azione, inCorso] = useActionState(confermaConfigurazione, iniziale);

  if (!nuova || !nuova.ok) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-zinc-700">
          Per proteggere l&apos;account del titolare serve, oltre alla password, un codice che cambia ogni 30
          secondi. Installa sul telefono un&apos;app di autenticazione gratuita (Google Authenticator o
          Microsoft Authenticator), poi premi il pulsante.
        </p>
        <Errore testo={nuova && !nuova.ok ? nuova.errore : null} />
        <button
          type="button"
          disabled={preparazione}
          onClick={() => avvia(async () => setNuova(await iniziaConfigurazione()))}
          className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-50"
        >
          {preparazione ? "Preparazione…" : "Configura la verifica"}
        </button>
      </div>
    );
  }

  return (
    <form action={azione} className="flex flex-col gap-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700">
        <li>Nell&apos;app di autenticazione tocca «+» e inquadra il codice QR.</li>
        <li>Se l&apos;app è su questo stesso telefono, scegli «inserisci chiave» e copia la chiave sotto.</li>
        <li>Scrivi qui il codice a 6 cifre che compare nell&apos;app.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR generato da Supabase come immagine SVG in linea */}
      <img src={nuova.qr} alt="Codice QR per l'app di autenticazione" className="mx-auto h-48 w-48 bg-white p-2" />
      <p className="break-all rounded-lg bg-zinc-100 px-3 py-2 text-center font-mono text-sm select-all">{nuova.segreto}</p>
      <input type="hidden" name="idFattore" value={nuova.idFattore} />
      <input type="hidden" name="da" value={da} />
      <CampoCodice />
      <Errore testo={stato.errore} />
      <button
        type="submit"
        disabled={inCorso}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-50"
      >
        {inCorso ? "Verifica in corso…" : "Attiva e accedi"}
      </button>
    </form>
  );
}
