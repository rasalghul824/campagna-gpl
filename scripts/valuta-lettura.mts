/**
 * Misura quanto bene Gemini legge le tessere vere.
 *
 *   npm run valuta-lettura
 *
 * Prepara la cartella prove-tessere/ (esclusa da GitHub: contiene targhe) con,
 * per ogni tessera, la foto e il risultato giusto scritto a mano:
 *   prove-tessere/01.jpg   prove-tessere/01.json
 * Formato del .json:
 *   { "targa": "AB123CD", "righe": [ { "riga": 1, "data": "2026-12-01", "litri": "40,5" } ] }
 *
 * Campi facoltativi per riga: "timbro" (true/false) viene confrontato se presente.
 * Usa la stessa chiamata dell'app (stesso modello, istruzioni e schema).
 * Tra una foto e l'altra aspetta qualche secondo per restare nei limiti del piano
 * gratuito di Gemini; se il limite scatta lo stesso, aspetta e riprova.
 * Alla fine scrive prove-tessere/risultati.json con il dettaglio.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { leggiFotoConGemini, LetturaNonRiuscita } from "../src/lib/server/gemini";
import { leggiLitri, oggiItalia } from "../src/lib/dominio/rifornimento";
import { normalizzaTarga } from "../src/lib/dominio/targa";
import { tipoImmagine } from "../src/lib/dominio/lettura";

type Attesa = { targa: string; difficolta?: string; righe: { riga: number; data: string; litri: string; timbro?: boolean }[] };
type Letta = {
  targa?: string | null;
  righe?: { riga: number; vuota?: boolean; data: string | null; litri: string | null; timbro?: boolean }[];
};

const PAUSA_MS = Number(process.env.PAUSA_MS ?? 6000);
const attendi = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function leggiConRiprova(dati: Uint8Array, tipo: string) {
  for (let tentativo = 1; ; tentativo++) {
    try {
      return await leggiFotoConGemini({ dati, tipo }, oggiItalia());
    } catch (e) {
      if (e instanceof LetturaNonRiuscita && (e.tipo === "quota" || e.tipo === "tempo" || e.tipo === "rete") && tentativo < 4) {
        process.stdout.write(` (${e.tipo}, attendo ${20 * tentativo}s)`);
        await attendi(20_000 * tentativo);
        continue;
      }
      throw e;
    }
  }
}

const CARTELLA = join(process.cwd(), "prove-tessere");
if (!existsSync(CARTELLA)) {
  console.error("Manca la cartella prove-tessere/ (vedi istruzioni in cima a questo file).");
  process.exit(1);
}

const foto = readdirSync(CARTELLA).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
if (foto.length === 0) {
  console.error("Nessuna foto in prove-tessere/.");
  process.exit(1);
}

const conti = { tessere: 0, targheGiuste: 0, righeAttese: 0, righeTrovate: 0, dateGiuste: 0, litriGiusti: 0, timbriAttesi: 0, timbriGiusti: 0, inventate: 0, errori: 0, perfette: 0 };
const perDifficolta = new Map<string, { tessere: number; perfette: number }>();
const dettagli: string[] = [];
const rapporto: { foto: string; difficolta?: string; problemi: string[]; letta?: unknown }[] = [];

for (const nome of foto) {
  const base = nome.replace(/\.[^.]+$/, "");
  const fileAtteso = join(CARTELLA, `${base}.json`);
  if (!existsSync(fileAtteso)) {
    dettagli.push(`${nome}: manca ${base}.json, saltata`);
    continue;
  }
  const attesa = JSON.parse(readFileSync(fileAtteso, "utf8")) as Attesa;
  const dati = new Uint8Array(readFileSync(join(CARTELLA, nome)));
  const tipo = tipoImmagine(dati);
  if (!tipo) {
    dettagli.push(`${nome}: non è un'immagine valida`);
    continue;
  }

  conti.tessere++;
  const diff = attesa.difficolta ?? "-";
  const statoDiff = perDifficolta.get(diff) ?? { tessere: 0, perfette: 0 };
  statoDiff.tessere++;
  perDifficolta.set(diff, statoDiff);
  if (conti.tessere > 1) await attendi(PAUSA_MS);
  process.stdout.write(`${nome}…`);
  let letta: Letta;
  try {
    letta = (await leggiConRiprova(dati, tipo)) as Letta;
  } catch (e) {
    conti.errori++;
    const msg = `errore ${e instanceof LetturaNonRiuscita ? e.tipo : (e as Error).message}`;
    dettagli.push(`${nome}: ${msg}`);
    rapporto.push({ foto: nome, difficolta: attesa.difficolta, problemi: [msg] });
    console.log(" errore");
    continue;
  }

  const problemi: string[] = [];
  if (normalizzaTarga(letta.targa ?? "") === normalizzaTarga(attesa.targa)) conti.targheGiuste++;
  else problemi.push(`targa letta "${letta.targa}" invece di ${attesa.targa}`);

  // Come l'app: le righe segnate vuote non contano.
  const lette = new Map((letta.righe ?? []).filter((r) => !r.vuota && (r.data || r.litri)).map((r) => [r.riga, r]));
  for (const a of attesa.righe) {
    conti.righeAttese++;
    const r = lette.get(a.riga);
    if (!r) {
      problemi.push(`riga ${a.riga} non trovata`);
      continue;
    }
    conti.righeTrovate++;
    if (r.data === a.data) conti.dateGiuste++;
    else problemi.push(`riga ${a.riga}: data ${r.data} invece di ${a.data}`);
    if (leggiLitri(r.litri) === leggiLitri(a.litri)) conti.litriGiusti++;
    else problemi.push(`riga ${a.riga}: litri ${r.litri} invece di ${a.litri}`);
    if (typeof a.timbro === "boolean") {
      conti.timbriAttesi++;
      if (r.timbro === a.timbro) conti.timbriGiusti++;
      else problemi.push(`riga ${a.riga}: timbro ${r.timbro ? "visto" : "non visto"} (atteso ${a.timbro ? "sì" : "no"})`);
    }
    lette.delete(a.riga);
  }
  conti.inventate += lette.size;
  if (lette.size) problemi.push(`${lette.size} righe lette che non esistono`);

  // Il timbro non sposta i litri: una scheda è "perfetta" se targa, righe, date e litri sono giusti.
  const gravi = problemi.filter((p) => !p.includes("timbro"));
  if (gravi.length === 0) {
    conti.perfette++;
    statoDiff.perfette++;
  }
  console.log(gravi.length ? ` ${gravi.length} errori` : " ok");
  dettagli.push(`${nome} [${diff}]: ${problemi.length ? problemi.join("; ") : "tutto giusto"}`);
  rapporto.push({ foto: nome, difficolta: attesa.difficolta, problemi, letta });
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "-");
console.log("\nDettaglio\n  " + dettagli.join("\n  "));
console.log(`
Risultato su ${conti.tessere} tessere
  Targhe giuste:      ${conti.targheGiuste}/${conti.tessere} (${pct(conti.targheGiuste, conti.tessere)})
  Righe trovate:      ${conti.righeTrovate}/${conti.righeAttese} (${pct(conti.righeTrovate, conti.righeAttese)})
  Date giuste:        ${conti.dateGiuste}/${conti.righeTrovate} (${pct(conti.dateGiuste, conti.righeTrovate)})
  Litri giusti:       ${conti.litriGiusti}/${conti.righeTrovate} (${pct(conti.litriGiusti, conti.righeTrovate)})
  Timbri giusti:      ${conti.timbriGiusti}/${conti.timbriAttesi} (${pct(conti.timbriGiusti, conti.timbriAttesi)})
  Schede perfette:    ${conti.perfette}/${conti.tessere} (${pct(conti.perfette, conti.tessere)})
${[...perDifficolta].map(([d, v]) => `    ${d}: ${v.perfette}/${v.tessere} perfette`).join("\n")}
  Righe inventate:    ${conti.inventate}
  Letture fallite:    ${conti.errori}
`);

writeFileSync(join(CARTELLA, "risultati.json"), JSON.stringify({ conti, rapporto }, null, 2));
console.log("Dettaglio salvato in prove-tessere/risultati.json");
