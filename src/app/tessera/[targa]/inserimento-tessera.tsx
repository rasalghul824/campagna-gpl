"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { EsitoLettura, RigaProposta } from "@/lib/dominio/lettura";
import type { RigaEsistente } from "@/lib/dominio/inserimento";
import { descriviDifferenza } from "@/lib/dominio/controlli";
import { comprimiFoto } from "@/lib/client/comprimi-foto";
import { leggiFoto } from "../azioni";
import { ModuloRighe } from "./modulo-righe";

type Lettura = Extract<EsitoLettura, { ok: true }>;

export function InserimentoTessera({
  tesseraId,
  proposta,
  oggi,
  esistenti,
}: {
  tesseraId: number;
  proposta: { foglio: number; riga: number };
  oggi: string;
  esistenti: RigaEsistente[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [inLettura, avviaLettura] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  const [lettura, setLettura] = useState<{ id: number; dati: Lettura } | null>(null);
  const [anteprima, setAnteprima] = useState<string | null>(null);

  // La foto resta solo nella memoria del telefono, per confrontarla con le righe.
  useEffect(() => () => {
    if (anteprima) URL.revokeObjectURL(anteprima);
  }, [anteprima]);

  function scegliFoto(file: File | undefined) {
    if (!file) return;
    setErrore(null);
    avviaLettura(async () => {
      try {
        const compressa = await comprimiFoto(file);
        setAnteprima(URL.createObjectURL(compressa));
        const form = new FormData();
        form.set("tesseraId", String(tesseraId));
        form.set("foto", compressa, "tessera.jpg");
        const esito = await leggiFoto(form);
        if (!esito.ok) {
          setErrore(esito.errore);
          setLettura(null);
        } else {
          setLettura({ id: Date.now(), dati: esito });
        }
      } catch {
        setErrore("Impossibile leggere la foto. Inserisci le righe a mano.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  function chiudiLettura() {
    setLettura(null);
    setAnteprima(null);
  }

  const righeLette: RigaProposta[] | undefined = lettura?.dati.righeNuove.length
    ? lettura.dati.righeNuove
    : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-zinc-300 p-4">
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => scegliFoto(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={inLettura}
          onClick={() => input.current?.click()}
          className="rounded-lg bg-blue-700 px-4 py-3 font-medium text-white disabled:opacity-60"
        >
          {inLettura ? "Lettura della foto…" : "📷 Fotografa la tessera"}
        </button>
        <p className="text-xs text-zinc-500">
          La foto viene letta e poi scartata: non viene salvata. Controlla sempre le righe prima di salvare.
        </p>
        {errore && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {errore}
          </p>
        )}
      </div>

      {lettura && (
        <section className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-medium">Dalla foto</h3>
            <button type="button" onClick={chiudiLettura} className="text-sm underline">
              Annulla lettura
            </button>
          </div>
          {anteprima && (
            // eslint-disable-next-line @next/next/no-img-element -- immagine locale, non ottimizzabile
            <img src={anteprima} alt="Foto della tessera" className="max-h-80 w-full rounded-lg object-contain" />
          )}
          {lettura.dati.differenze.length > 0 && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
              <p className="font-medium">Righe già registrate che sulla scheda risultano diverse:</p>
              <ul className="mt-1 list-disc pl-5">
                {lettura.dati.differenze.map((d) => (
                  <li key={`${d.foglio}-${d.riga}`}>{descriviDifferenza(d)}</li>
                ))}
              </ul>
              <p className="mt-1">
                Possibile correzione a penna dopo la registrazione. Le righe registrate non cambiano; la segnalazione è
                stata salvata per il titolare.
              </p>
            </div>
          )}
          {lettura.dati.avvisi.map((a) => (
            <p key={a} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {a}
            </p>
          ))}
          <p className="text-sm text-zinc-700">
            {lettura.dati.righeNuove.length === 0
              ? "Nessuna riga nuova da aggiungere."
              : `${lettura.dati.righeNuove.length} righe nuove proposte qui sotto.`}
            {lettura.dati.giaRegistrate > 0 &&
              ` ${lettura.dati.giaRegistrate} righe della foto erano già registrate e sono state saltate.`}
          </p>
        </section>
      )}

      <ModuloRighe
        key={lettura?.id ?? "manuale"}
        tesseraId={tesseraId}
        proposta={proposta}
        oggi={oggi}
        esistenti={esistenti}
        righeIniziali={righeLette}
        richiediConferma={
          lettura && !lettura.dati.targaCoincide
            ? `Ho controllato: questa tessera è davvero della targa giusta`
            : undefined
        }
        onSalvate={righeLette ? chiudiLettura : undefined}
      />
    </div>
  );
}
