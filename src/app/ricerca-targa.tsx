"use client";

import { useActionState } from "react";
import { cercaTarga, type StatoSemplice } from "@/app/tessera/azioni";

const iniziale: StatoSemplice = { errore: null };

export function RicercaTarga() {
  const [stato, azione, inCorso] = useActionState(cercaTarga, iniziale);
  return (
    <form action={azione} className="flex flex-col gap-2" role="search">
      <label htmlFor="targa" className="text-sm font-medium">
        Cerca targa
      </label>
      <div className="flex gap-2">
        <input
          id="targa"
          name="targa"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="AB123CD"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-3 text-lg uppercase tracking-wider"
        />
        <button
          type="submit"
          disabled={inCorso}
          className="rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white disabled:opacity-50"
        >
          Cerca
        </button>
      </div>
      {stato.errore && (
        <p role="alert" className="text-sm text-red-700">
          {stato.errore}
        </p>
      )}
    </form>
  );
}
