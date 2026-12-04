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
 * Usa la stessa chiamata dell'app (stesso modello, istruzioni e schema).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { leggiFotoConGemini, LetturaNonRiuscita } from "../src/lib/server/gemini";
import { leggiLitri, oggiItalia } from "../src/lib/dominio/rifornimento";
import { normalizzaTarga } from "../src/lib/dominio/targa";
import { tipoImmagine } from "../src/lib/dominio/lettura";

type Attesa = { targa: string; righe: { riga: number; data: string; litri: string }[] };
type Letta = { targa?: string | null; righe?: { riga: number; data: string | null; litri: string | null }[] };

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

const conti = { tessere: 0, targheGiuste: 0, righeAttese: 0, righeTrovate: 0, dateGiuste: 0, litriGiusti: 0, inventate: 0, errori: 0 };
const dettagli: string[] = [];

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
  let letta: Letta;
  try {
    letta = (await leggiFotoConGemini({ dati, tipo }, oggiItalia())) as Letta;
  } catch (e) {
    conti.errori++;
    dettagli.push(`${nome}: errore ${e instanceof LetturaNonRiuscita ? e.tipo : (e as Error).message}`);
    continue;
  }

  const problemi: string[] = [];
  if (normalizzaTarga(letta.targa ?? "") === normalizzaTarga(attesa.targa)) conti.targheGiuste++;
  else problemi.push(`targa letta "${letta.targa}" invece di ${attesa.targa}`);

  const lette = new Map((letta.righe ?? []).map((r) => [r.riga, r]));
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
    lette.delete(a.riga);
  }
  conti.inventate += lette.size;
  if (lette.size) problemi.push(`${lette.size} righe lette che non esistono`);

  dettagli.push(`${nome}: ${problemi.length ? problemi.join("; ") : "tutto giusto"}`);
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "-");
console.log("\nDettaglio\n  " + dettagli.join("\n  "));
console.log(`
Risultato su ${conti.tessere} tessere
  Targhe giuste:      ${conti.targheGiuste}/${conti.tessere} (${pct(conti.targheGiuste, conti.tessere)})
  Righe trovate:      ${conti.righeTrovate}/${conti.righeAttese} (${pct(conti.righeTrovate, conti.righeAttese)})
  Date giuste:        ${conti.dateGiuste}/${conti.righeTrovate} (${pct(conti.dateGiuste, conti.righeTrovate)})
  Litri giusti:       ${conti.litriGiusti}/${conti.righeTrovate} (${pct(conti.litriGiusti, conti.righeTrovate)})
  Righe inventate:    ${conti.inventate}
  Letture fallite:    ${conti.errori}
`);
