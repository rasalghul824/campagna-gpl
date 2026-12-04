"use client";

import { useActionState, useState } from "react";
import { valutaPremio } from "@/lib/dominio/premio";
import { BONUS_EURO } from "@/lib/dominio/regole";
import { registraPremio, type StatoPremio } from "../azioni";

const iniziale: StatoPremio = { errore: null, registrato: null };

export function PulsantePremio({ tesseraId, litriDisponibili }: { tesseraId: number; litriDisponibili: number }) {
  const [stato, azione, inCorso] = useActionState(registraPremio, iniziale);
  const [confermato, setConfermato] = useState(false);
  const valutazione = valutaPremio(litriDisponibili);

  if (stato.registrato !== null && !stato.errore) {
    return (
      <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">
        Premio registrato ({stato.registrato.toLocaleString("it-IT")} L azzerati). Il conteggio riparte da 0.
      </p>
    );
  }
  if (valutazione.stato === "nessun-litro") {
    return <p className="text-sm text-zinc-500">{valutazione.messaggio}</p>;
  }

  const serveConferma = valutazione.stato === "sotto-soglia";
  return (
    <form
      action={azione}
      className={`flex flex-col gap-3 rounded-xl border p-4 ${serveConferma ? "border-zinc-200" : "border-green-400 bg-green-50"}`}
    >
      <input type="hidden" name="tesseraId" value={tesseraId} />
      <p className="text-sm">{valutazione.messaggio}</p>
      {serveConferma && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <input
            type="checkbox"
            name="conferma"
            value="si"
            checked={confermato}
            onChange={(e) => setConfermato(e.target.checked)}
            className="mt-1"
          />
          {valutazione.conferma}
        </label>
      )}
      {stato.errore && (
        <p role="alert" className="text-sm text-red-700">
          {stato.errore}
        </p>
      )}
      <button
        type="submit"
        disabled={inCorso || (serveConferma && !confermato)}
        className="rounded-lg bg-green-700 px-4 py-3 font-medium text-white disabled:opacity-40"
      >
        {inCorso ? "Registrazione…" : `Premio dato: ${BONUS_EURO} €`}
      </button>
    </form>
  );
}
