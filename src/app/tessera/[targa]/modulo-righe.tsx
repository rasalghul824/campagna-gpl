"use client";

import { useActionState, useState } from "react";
import type { RigaProposta } from "@/lib/dominio/lettura";
import type { RigaEsistente } from "@/lib/dominio/inserimento";
import { controllaCoerenza } from "@/lib/dominio/controlli";
import { INIZIO_CAMPAGNA } from "@/lib/dominio/regole";
import { aggiungiRighe, type StatoRighe } from "../azioni";

type RigaModulo = { foglio: string; riga: string; data: string; litri: string; avviso?: string | null };

const iniziale: StatoRighe = { errore: null, erroriRighe: [], salvate: 0 };
const MAX = 30;

export function ModuloRighe({
  tesseraId,
  proposta,
  oggi,
  esistenti,
  righeIniziali,
  richiediConferma,
  onSalvate,
}: {
  tesseraId: number;
  proposta: { foglio: number; riga: number };
  oggi: string;
  esistenti: RigaEsistente[];
  /** Righe lette dalla foto, da controllare prima di salvare. */
  righeIniziali?: RigaProposta[];
  /** Se presente, va spuntata prima di poter salvare (es. targa diversa sulla foto). */
  richiediConferma?: string;
  onSalvate?: () => void;
}) {
  const nuova = (foglio: number, riga: number): RigaModulo => ({
    foglio: String(foglio),
    riga: String(riga),
    data: oggi,
    litri: "",
  });

  const daFoto = Boolean(righeIniziali?.length);
  const [righe, setRighe] = useState<RigaModulo[]>(
    daFoto ? righeIniziali!.map((r) => ({ ...r })) : [nuova(proposta.foglio, proposta.riga)],
  );
  const [confermato, setConfermato] = useState(false);
  const [stato, azione, inCorso] = useActionState(async (prec: StatoRighe, form: FormData) => {
    const esito = await aggiungiRighe(prec, form);
    // Dopo un salvataggio riuscito il modulo riparte dalla riga successiva.
    if (esito.salvate > 0) {
      const ultima = righe[righe.length - 1];
      setRighe([nuova(Number(ultima.foglio), Number(ultima.riga) + 1)]);
      onSalvate?.();
    }
    return esito;
  }, iniziale);

  const errorePer = (i: number) => stato.erroriRighe.find((e) => e.indice === i)?.messaggio;
  // Controlli di coerenza ricalcolati a ogni modifica: avvisano, non bloccano.
  const coerenza = controllaCoerenza(righe, esistenti, { inizioCampagna: INIZIO_CAMPAGNA });
  const avvisiPer = (i: number) => [avvisoLettura(righe[i]), ...(coerenza.perRiga.get(i) ?? [])].filter(Boolean) as string[];

  function aggiorna(i: number, campo: keyof RigaModulo, valore: string) {
    // Una riga corretta a mano perde l'avviso della lettura.
    setRighe((attuali) => attuali.map((r, j) => (j === i ? { ...r, [campo]: valore, avviso: null } : r)));
  }

  function aggiungi() {
    const ultima = righe[righe.length - 1];
    setRighe([...righe, { ...nuova(Number(ultima.foglio), Number(ultima.riga) + 1), data: ultima.data }]);
  }

  return (
    <form action={azione} className="flex flex-col gap-3">
      <input type="hidden" name="tesseraId" value={tesseraId} />
      <input type="hidden" name="origine" value={daFoto ? "foto" : "manuale"} />
      <input
        type="hidden"
        name="righe"
        value={JSON.stringify(righe.map((r) => ({ foglio: r.foglio, riga: r.riga, data: r.data, litri: r.litri })))}
      />

      {righe.map((r, i) => (
        <fieldset
          key={i}
          className={`grid grid-cols-[3.5rem_3.5rem_1fr_5.5rem_auto] items-end gap-2 rounded-lg border p-2 ${
            errorePer(i) ? "border-red-400 bg-red-50" : avvisiPer(i).length ? "border-amber-400 bg-amber-50" : "border-zinc-200"
          }`}
        >
          <legend className="sr-only">Riga {i + 1}</legend>
          <label className="flex flex-col text-xs">
            Foglio
            <input
              value={r.foglio}
              onChange={(e) => aggiorna(i, "foglio", e.target.value)}
              inputMode="numeric"
              className="rounded border border-zinc-300 px-2 py-2 text-base"
            />
          </label>
          <label className="flex flex-col text-xs">
            Riga
            <input
              value={r.riga}
              onChange={(e) => aggiorna(i, "riga", e.target.value)}
              inputMode="numeric"
              className="rounded border border-zinc-300 px-2 py-2 text-base"
            />
          </label>
          <label className="flex flex-col text-xs">
            Data
            <input
              type="date"
              value={r.data}
              max={oggi}
              onChange={(e) => aggiorna(i, "data", e.target.value)}
              className="rounded border border-zinc-300 px-2 py-2 text-base"
            />
          </label>
          <label className="flex flex-col text-xs">
            Litri
            <input
              value={r.litri}
              onChange={(e) => aggiorna(i, "litri", e.target.value)}
              inputMode="decimal"
              placeholder="45,5"
              className="rounded border border-zinc-300 px-2 py-2 text-base"
            />
          </label>
          <button
            type="button"
            aria-label={`Togli riga ${i + 1}`}
            disabled={righe.length === 1}
            onClick={() => setRighe(righe.filter((_, j) => j !== i))}
            className="px-2 py-2 text-zinc-500 disabled:opacity-30"
          >
            ✕
          </button>
          {errorePer(i) && <p className="col-span-5 text-sm text-red-700">{errorePer(i)}</p>}
          {!errorePer(i) &&
            avvisiPer(i).map((a) => (
              <p key={a} className="col-span-5 text-sm text-amber-800">
                {a}
              </p>
            ))}
        </fieldset>
      ))}

      <button
        type="button"
        onClick={aggiungi}
        disabled={righe.length >= MAX}
        className="self-start text-sm font-medium underline disabled:opacity-40"
      >
        + Aggiungi un&apos;altra riga
      </button>

      {stato.errore && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {stato.errore}
        </p>
      )}
      {stato.salvate > 0 && !stato.errore && (
        <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          {stato.salvate === 1 ? "1 riga salvata." : `${stato.salvate} righe salvate.`}
        </p>
      )}

      {coerenza.generali.map((a) => (
        <p key={a} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {a}
        </p>
      ))}

      {richiediConferma && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <input type="checkbox" checked={confermato} onChange={(e) => setConfermato(e.target.checked)} className="mt-1" />
          {richiediConferma}
        </label>
      )}

      <button
        type="submit"
        disabled={inCorso || (Boolean(richiediConferma) && !confermato)}
        className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50"
      >
        {inCorso ? "Salvataggio…" : righe.length === 1 ? "Salva la riga" : `Salva ${righe.length} righe`}
      </button>
    </form>
  );
}

function avvisoLettura(r: RigaModulo): string | null {
  return r.avviso ?? null;
}
