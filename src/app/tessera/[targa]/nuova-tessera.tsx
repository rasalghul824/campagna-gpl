"use client";

import { useActionState } from "react";
import { creaTessera, type StatoSemplice } from "../azioni";

const iniziale: StatoSemplice = { errore: null };

export function NuovaTessera({ targa, avviso }: { targa: string; avviso: string | null }) {
  const [stato, azione, inCorso] = useActionState(creaTessera, iniziale);
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4">
      <div>
        <h2 className="text-lg font-medium">Nessuna tessera per {targa}</h2>
        <p className="text-sm text-zinc-600">Controlla la targa. Se è giusta, crea la tessera del cliente.</p>
      </div>
      {avviso && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{avviso}</p>}
      <form action={azione} className="flex flex-col gap-3">
        <input type="hidden" name="targa" value={targa} />
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Numero stampato sulla tessera (se c&apos;è)</span>
          <input
            name="numero"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            className="rounded-lg border border-zinc-300 px-3 py-3 text-base"
          />
        </label>
        {stato.errore && (
          <p role="alert" className="text-sm text-red-700">
            {stato.errore}
          </p>
        )}
        <button
          type="submit"
          disabled={inCorso}
          className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "Creazione…" : `Crea tessera ${targa}`}
        </button>
      </form>
    </section>
  );
}
