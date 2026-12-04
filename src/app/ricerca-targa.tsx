"use client";

import Link from "next/link";
import { useActionState } from "react";
import { cercaTarga, type StatoRicerca } from "@/app/tessera/azioni";

const iniziale: StatoRicerca = { errore: null, testo: "", risultati: [] };
const litri = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });

export function RicercaTarga() {
  const [stato, azione, inCorso] = useActionState(cercaTarga, iniziale);
  return (
    <div className="flex flex-col gap-3">
      <form action={azione} className="flex flex-col gap-2" role="search">
        <label htmlFor="targa" className="text-sm font-medium">
          Cerca targa (anche solo una parte)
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
            {inCorso ? "…" : "Cerca"}
          </button>
        </div>
        {stato.errore && (
          <p role="alert" className="text-sm text-red-700">
            {stato.errore}
          </p>
        )}
      </form>

      {stato.risultati.length > 0 && (
        <section aria-label="Risultati">
          <p className="mb-1 text-sm text-zinc-600">
            {stato.risultati.length === 20 ? "Prime 20 tessere" : `${stato.risultati.length} tessere`} con «{stato.testo}»:
          </p>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {stato.risultati.map((r) => (
              <li key={r.targa}>
                <Link
                  href={`/tessera/${r.targa}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-zinc-50"
                >
                  <span className="font-mono text-lg tracking-wider">
                    {r.targa}
                    {!r.attiva && <span className="ml-2 text-xs text-zinc-500">disattivata</span>}
                  </span>
                  <span className={`text-sm ${r.dirittoBonus ? "font-medium text-green-700" : "text-zinc-600"}`}>
                    {litri.format(r.litriDisponibili)} L{r.dirittoBonus && " · premio"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
