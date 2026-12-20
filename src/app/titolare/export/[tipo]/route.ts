import { NextResponse, type NextRequest } from "next/server";
import { utenteCorrente } from "@/lib/server/utente";
import { conteggioRifornimenti, elencoClienti, elencoPremi, elencoRifornimenti, nomiPersonale } from "@/lib/server/tessere";
import { creaCsv } from "@/lib/dominio/csv";
import { oggiItalia } from "@/lib/dominio/rifornimento";
import { SOGLIA_LITRI } from "@/lib/dominio/regole";

const dataOra = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });

/** Export CSV per Excel, solo per il titolare. Tipi: clienti, rifornimenti, premi. */
export async function GET(_request: NextRequest, { params }: RouteContext<"/titolare/export/[tipo]">) {
  const utente = await utenteCorrente();
  // A chi non è titolare l'indirizzo risulta inesistente.
  if (!utente || utente.ruolo !== "titolare") return new NextResponse("Non trovato", { status: 404 });

  const { tipo } = await params;
  let csv: string;

  if (tipo === "clienti") {
    const [clienti, conteggio] = await Promise.all([elencoClienti(), conteggioRifornimenti()]);
    csv = creaCsv(clienti, [
      { titolo: "Targa", valore: (c) => c.targa },
      { titolo: "Attiva", valore: (c) => c.attiva },
      { titolo: "Rifornimenti", valore: (c) => conteggio.get(c.id) ?? 0 },
      { titolo: "Litri totali", valore: (c) => c.litriTotali },
      { titolo: `Litri raccolti (su ${SOGLIA_LITRI})`, valore: (c) => c.litriDisponibili },
      { titolo: "Ha diritto al premio", valore: (c) => c.dirittoBonus },
      { titolo: "Premi ricevuti", valore: (c) => c.bonusDati },
      { titolo: "Ultimo rifornimento", valore: (c) => c.ultimoRifornimento },
      { titolo: "Ultimo premio", valore: (c) => (c.ultimoPremio ? dataOra.format(new Date(c.ultimoPremio)) : null) },
    ]);
  } else if (tipo === "rifornimenti" || tipo === "premi") {
    const [clienti, nomi] = await Promise.all([elencoClienti(), nomiPersonale()]);
    const targhe = new Map(clienti.map((c) => [c.id, c.targa]));
    if (tipo === "rifornimenti") {
      const righe = await elencoRifornimenti();
      csv = creaCsv(righe, [
        { titolo: "Targa", valore: (r) => targhe.get(r.tesseraId) },
        { titolo: "Foglio", valore: (r) => r.foglio },
        { titolo: "Riga", valore: (r) => r.riga },
        { titolo: "Data", valore: (r) => r.data },
        { titolo: "Litri", valore: (r) => r.litri },
        { titolo: "Da foto", valore: (r) => r.origine === "foto" },
        { titolo: "Inserito da", valore: (r) => nomi.get(r.inseritoDa) ?? r.inseritoDa },
        { titolo: "Inserito il", valore: (r) => dataOra.format(new Date(r.inseritoIl)) },
        { titolo: "Annullata", valore: (r) => r.annullato },
        { titolo: "Motivo annullamento", valore: (r) => r.motivoAnnullamento },
      ]);
    } else {
      const premi = await elencoPremi();
      csv = creaCsv(premi, [
        { titolo: "Targa", valore: (p) => targhe.get(p.tesseraId) },
        { titolo: "Dato il", valore: (p) => dataOra.format(new Date(p.datoIl)) },
        { titolo: "Dato da", valore: (p) => nomi.get(p.datoDa) ?? p.datoDa },
        { titolo: "Litri azzerati", valore: (p) => p.litriAlMomento },
        { titolo: "Sotto soglia", valore: (p) => p.litriAlMomento < SOGLIA_LITRI },
        { titolo: "Annullato", valore: (p) => p.annullato },
        { titolo: "Motivo annullamento", valore: (p) => p.motivo },
      ]);
    }
  } else {
    return new NextResponse("Non trovato", { status: 404 });
  }

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="campagna-gpl-${tipo}-${oggiItalia()}.csv"`,
      "cache-control": "no-store",
    },
  });
}
