import Link from "next/link";
import { Suspense } from "react";
import { richiediTitolare } from "@/lib/server/utente";
import { conteggioRifornimenti, elencoClienti } from "@/lib/server/tessere";
import { ordinaClienti, type Ordine } from "@/lib/dominio/ricerca";
import { SOGLIA_LITRI } from "@/lib/dominio/regole";

const litri = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });
const data = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" });

export default function PaginaClienti({ searchParams }: PageProps<"/titolare/clienti">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <Link href="/titolare" className="text-sm underline">
        ← Pannello del titolare
      </Link>
      <h1 className="text-2xl font-semibold">Clienti</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Elenco searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const ORDINI: { valore: Ordine; etichetta: string }[] = [
  { valore: "litri", etichetta: "Più litri" },
  { valore: "rifornimenti", etichetta: "Più fedeli" },
  { valore: "recenti", etichetta: "Più recenti" },
  { valore: "targa", etichetta: "Targa A–Z" },
];

async function Elenco({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediTitolare();
  const parametri = await searchParams;
  const ordine: Ordine = ORDINI.some((o) => o.valore === parametri.ordine) ? (parametri.ordine as Ordine) : "litri";
  const soloPremio = parametri.solo === "premio";

  const [tutti, conteggio] = await Promise.all([elencoClienti(), conteggioRifornimenti()]);
  const clienti = ordinaClienti(
    tutti
      .filter((c) => !soloPremio || (c.dirittoBonus && c.attiva))
      .map((c) => ({ ...c, rifornimenti: conteggio.get(c.id) ?? 0 })),
    ordine,
  );
  const classifica = ordine === "rifornimenti";
  const link = (o: Ordine, solo: boolean) => `/titolare/clienti?ordine=${o}${solo ? "&solo=premio" : ""}`;

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm">
        {ORDINI.map((o) => (
          <Link
            key={o.valore}
            href={link(o.valore, soloPremio)}
            className={`rounded-full border px-3 py-1 ${ordine === o.valore ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300"}`}
          >
            {o.etichetta}
          </Link>
        ))}
        <Link
          href={link(ordine, !soloPremio)}
          className={`rounded-full border px-3 py-1 ${soloPremio ? "border-green-700 bg-green-700 text-white" : "border-zinc-300"}`}
        >
          Solo da premiare
        </Link>
      </nav>

      <p className="text-sm text-zinc-600">
        {clienti.length} {clienti.length === 1 ? "tessera" : "tessere"}
        {classifica && " · in ordine di numero di rifornimenti (righe annullate escluse)"}
      </p>

      {clienti.length === 0 ? (
        <p className="text-sm text-zinc-600">Nessuna tessera.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {clienti.map((c, i) => (
            <li key={c.id}>
              <Link href={`/tessera/${c.targa}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                <span>
                  {classifica && <span className="mr-2 inline-block w-7 text-right text-sm text-zinc-500">{i + 1}.</span>}
                  <span className="font-mono text-lg tracking-wider">{c.targa}</span>
                  {!c.attiva && <span className="ml-2 text-xs text-zinc-500">disattivata</span>}
                  <span className="block text-xs text-zinc-500">
                    <span className={classifica ? "font-medium text-zinc-900" : ""}>
                      {c.rifornimenti} {c.rifornimenti === 1 ? "rifornimento" : "rifornimenti"}
                    </span>
                    {c.ultimoRifornimento && ` · ultimo ${data.format(new Date(`${c.ultimoRifornimento}T00:00:00Z`))}`}
                    {c.bonusDati > 0 && ` · ${c.bonusDati} premi`}
                  </span>
                </span>
                <span className={`text-right text-sm ${c.dirittoBonus ? "font-medium text-green-700" : ""}`}>
                  {litri.format(c.litriDisponibili)} / {SOGLIA_LITRI} L
                  {c.dirittoBonus && <span className="block text-xs">da premiare</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
