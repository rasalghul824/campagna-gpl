"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { accedi, type StatoAccesso } from "./azioni";

const iniziale: StatoAccesso = { errore: null };

export function ModuloAccesso() {
  const parametri = useSearchParams();
  const da = parametri.get("da") ?? "/";
  const disabilitato = parametri.get("motivo") === "non-abilitato";
  const [stato, azione, inCorso] = useActionState(accedi, iniziale);

  return (
    <form action={azione} className="flex flex-col gap-4">
      <input type="hidden" name="da" value={da} />
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          inputMode="email"
          className="rounded-lg border border-zinc-300 px-3 py-3 text-base"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Password</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          className="rounded-lg border border-zinc-300 px-3 py-3 text-base"
        />
      </label>
      {disabilitato && !stato.errore && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Il tuo account non è abilitato. Rivolgiti al titolare.
        </p>
      )}
      {stato.errore && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {stato.errore}
        </p>
      )}
      <button
        type="submit"
        disabled={inCorso}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-50"
      >
        {inCorso ? "Accesso in corso…" : "Accedi"}
      </button>
    </form>
  );
}
