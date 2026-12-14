"use client";

import { useActionState, useState } from "react";
import { MOTIVO_MAX } from "@/lib/dominio/premio";
import { NOTA_MAX } from "@/lib/dominio/correzione";
import { correggiTessera, eliminaTessera, type StatoSemplice } from "../azioni";

const iniziale: StatoSemplice = { errore: null };

type Props = {
  tesseraId: number;
  targa: string;
  numero: number | null;
  nota: string | null;
  righe: number;
  premi: number;
};

/**
 * Correggere (targa, numero, nota) o eliminare una tessera creata per errore.
 * Si mostra al titolare sempre e agli altri solo finché la tessera è vuota:
 * la stessa regola la applica il database.
 */
export function GestioneTessera(props: Props) {
  const [aperto, setAperto] = useState<"nessuno" | "correggi" | "elimina">("nessuno");

  if (aperto === "nessuno") {
    return (
      <div className="flex flex-wrap gap-4 text-sm">
        <button type="button" onClick={() => setAperto("correggi")} className="underline">
          Correggi tessera
        </button>
        <button type="button" onClick={() => setAperto("elimina")} className="text-red-700 underline">
          Elimina tessera
        </button>
      </div>
    );
  }
  const chiudi = () => setAperto("nessuno");
  return aperto === "correggi" ? <Correggi {...props} chiudi={chiudi} /> : <Elimina {...props} chiudi={chiudi} />;
}

const campo = "rounded-lg border border-zinc-300 px-3 py-2";

function Correggi({ tesseraId, targa, numero, nota, chiudi }: Props & { chiudi: () => void }) {
  const [stato, azione, inCorso] = useActionState(correggiTessera, iniziale);
  return (
    <form action={azione} className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4">
      <h2 className="text-lg font-medium">Correggi tessera</h2>
      <input type="hidden" name="tesseraId" value={tesseraId} />
      <label className="flex flex-col gap-1 text-sm">
        Targa
        <input
          name="targa"
          required
          defaultValue={targa}
          autoCapitalize="characters"
          autoComplete="off"
          className={`${campo} font-mono text-lg tracking-wider uppercase`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Numero tessera (facoltativo)
        <input name="numero" inputMode="numeric" defaultValue={numero ?? ""} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nota (facoltativa)
        <input name="nota" maxLength={NOTA_MAX} defaultValue={nota ?? ""} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Motivo della correzione
        <input
          name="motivo"
          required
          minLength={3}
          maxLength={MOTIVO_MAX}
          placeholder="es. targa scritta male"
          className={campo}
        />
      </label>
      <p className="text-xs text-zinc-500">
        Righe e premi restano su questa tessera. La correzione resta nel registro attività.
      </p>
      {stato.errore && (
        <p role="alert" className="text-sm text-red-700">
          {stato.errore}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={inCorso}
          className="rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "Salvataggio…" : "Salva correzione"}
        </button>
        <button type="button" onClick={chiudi} className="px-3 py-2 text-sm underline">
          Chiudi
        </button>
      </div>
    </form>
  );
}

function Elimina({ tesseraId, targa, righe, premi, chiudi }: Props & { chiudi: () => void }) {
  const [stato, azione, inCorso] = useActionState(eliminaTessera, iniziale);
  const vuota = righe === 0 && premi === 0;
  return (
    <form action={azione} className="flex flex-col gap-3 rounded-xl border border-red-300 bg-red-50 p-4">
      <h2 className="text-lg font-medium text-red-900">Elimina tessera {targa}</h2>
      <input type="hidden" name="tesseraId" value={tesseraId} />
      <p className="text-sm text-red-900">
        {vuota
          ? "La tessera non ha righe né premi: sparirà dall'elenco."
          : `Spariranno anche ${righe} ${righe === 1 ? "riga" : "righe"} e ${premi} ${premi === 1 ? "premio" : "premi"}. ` +
            "Se la targa è solo scritta male, usa invece «Correggi tessera». Una copia resta nell'archivio del titolare."}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        Motivo
        <input
          name="motivo"
          required
          minLength={3}
          maxLength={MOTIVO_MAX}
          placeholder="es. creata per errore"
          className={`${campo} bg-white`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Per confermare, riscrivi la targa {targa}
        <input
          name="conferma"
          required
          autoCapitalize="characters"
          autoComplete="off"
          className={`${campo} bg-white font-mono uppercase`}
        />
      </label>
      {stato.errore && (
        <p role="alert" className="text-sm text-red-700">
          {stato.errore}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={inCorso}
          className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "Eliminazione…" : "Elimina definitivamente"}
        </button>
        <button type="button" onClick={chiudi} className="px-3 py-2 text-sm underline">
          Chiudi
        </button>
      </div>
    </form>
  );
}
