import Link from "next/link";
import { Suspense } from "react";
import { richiediTitolare } from "@/lib/server/utente";
import { creaClientServer } from "@/lib/server/supabase";

export default function PaginaTitolare() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-6 py-8">
      <Link href="/" className="text-sm underline">
        ← Torna alla home
      </Link>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Pannello />
      </Suspense>
    </main>
  );
}

const ETICHETTE: Record<string, string> = {
  accesso: "accesso",
  uscita: "uscita",
  crea_tessera: "nuova tessera",
  aggiungi_righe: "righe aggiunte",
  lettura_foto: "foto letta",
  riga_diversa_su_foto: "⚠ riga registrata diversa sulla scheda",
  annulla_rifornimento: "riga annullata",
  annulla_bonus: "premio annullato",
};

const formatoData = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});

async function Pannello() {
  await richiediTitolare();
  const supabase = await creaClientServer();

  // Le regole del database permettono queste letture solo al titolare.
  const [{ data: profili }, { data: eventi }] = await Promise.all([
    supabase.from("profili").select("id, nome, ruolo, attivo").order("nome"),
    supabase
      .from("registro_attivita")
      .select("id, utente_id, azione, dettagli, creato_il")
      .order("creato_il", { ascending: false })
      .limit(30),
  ]);

  const nomi = new Map((profili ?? []).map((p) => [p.id, p.nome]));

  return (
    <>
      <h1 className="text-2xl font-semibold">Pannello del titolare</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Personale</h2>
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {(profili ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>{p.nome}</span>
              <span className="text-zinc-600">
                {p.ruolo}
                {!p.attivo && " · disattivato"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Ultime attività</h2>
        {(eventi ?? []).length === 0 ? (
          <p className="text-sm text-zinc-600">Nessuna attività registrata.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
            {(eventi ?? []).map((e) => (
              <li key={e.id} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <span className={e.azione === "riga_diversa_su_foto" ? "font-medium text-red-700" : ""}>
                  {nomi.get(e.utente_id) ?? "?"} · {ETICHETTE[e.azione] ?? e.azione}
                  {typeof e.dettagli?.targa === "string" && ` · ${e.dettagli.targa}`}
                </span>
                <time className="text-zinc-600">{formatoData.format(new Date(e.creato_il))}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
