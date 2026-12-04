"use client";

import { useActionState, useState } from "react";
import { MOTIVO_MAX } from "@/lib/dominio/premio";
import { annullaVoce, type StatoSemplice } from "../azioni";

const iniziale: StatoSemplice = { errore: null };

/** Solo per il titolare: annulla una riga o un premio indicando il motivo. */
export function AnnullaVoce({ tipo, id }: { tipo: "riga" | "premio"; id: number }) {
  const [aperto, setAperto] = useState(false);
  const [stato, azione, inCorso] = useActionState(annullaVoce, iniziale);

  if (!aperto) {
    return (
      <button type="button" onClick={() => setAperto(true)} className="text-xs text-red-700 underline">
        Annulla
      </button>
    );
  }
  return (
    <form action={azione} className="mt-2 flex w-full flex-col gap-2">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      <input
        name="motivo"
        required
        minLength={3}
        maxLength={MOTIVO_MAX}
        placeholder={tipo === "riga" ? "Motivo (es. letto 80 invece di 30)" : "Motivo (es. targa sbagliata)"}
        className="rounded border border-zinc-300 px-2 py-2 text-sm"
      />
      {stato.errore && <p className="text-xs text-red-700">{stato.errore}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={inCorso}
          className="rounded bg-red-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "Annullamento…" : `Annulla ${tipo === "riga" ? "la riga" : "il premio"}`}
        </button>
        <button type="button" onClick={() => setAperto(false)} className="px-3 py-2 text-xs underline">
          Chiudi
        </button>
      </div>
    </form>
  );
}
