"use client";

import { useActionState } from "react";
import { cambiaPassword, type StatoPassword } from "./azioni";

const iniziale: StatoPassword = { errore: null, fatto: false };

export function ModuloPassword() {
  const [stato, azione, inCorso] = useActionState(cambiaPassword, iniziale);
  if (stato.fatto) {
    return (
      <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">
        Password cambiata. Usala dal prossimo accesso.
      </p>
    );
  }
  const campo = "rounded-lg border border-zinc-300 px-3 py-3 text-base";
  return (
    <form action={azione} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Password attuale
        <input name="attuale" type="password" required autoComplete="current-password" className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Nuova password (almeno 10 caratteri)
        <input name="nuova" type="password" required minLength={10} autoComplete="new-password" className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Ripeti la nuova password
        <input name="ripeti" type="password" required minLength={10} autoComplete="new-password" className={campo} />
      </label>
      {stato.errore && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {stato.errore}
        </p>
      )}
      <button type="submit" disabled={inCorso} className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50">
        {inCorso ? "Cambio in corso…" : "Cambia password"}
      </button>
    </form>
  );
}
