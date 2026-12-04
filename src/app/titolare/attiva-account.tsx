"use client";

import { useActionState } from "react";
import { impostaAttivo, type StatoPersonale } from "./azioni";

const iniziale: StatoPersonale = { errore: null };

export function AttivaAccount({ id, nome, attivo }: { id: string; nome: string; attivo: boolean }) {
  const [stato, azione, inCorso] = useActionState(impostaAttivo, iniziale);
  return (
    <form
      action={azione}
      onSubmit={(e) => {
        if (attivo && !window.confirm(`Disattivare ${nome}? Non potrà più accedere.`)) e.preventDefault();
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="attivo" value={attivo ? "no" : "si"} />
      <button
        type="submit"
        disabled={inCorso}
        className={`rounded border px-2 py-1 text-xs ${attivo ? "border-red-300 text-red-700" : "border-green-400 text-green-800"} disabled:opacity-50`}
      >
        {attivo ? "Disattiva" : "Riattiva"}
      </button>
      {stato.errore && <span className="text-xs text-red-700">{stato.errore}</span>}
    </form>
  );
}
