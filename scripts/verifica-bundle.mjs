/**
 * Dopo `next build`: cerca le chiavi segrete nei file che vengono spediti
 * al browser (.next/static). Se ne trova anche solo una, fallisce.
 * In CI la compilazione usa chiavi finte riconoscibili proprio per questo.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const CARTELLA = join(process.cwd(), ".next", "static");
const segreti = ["SUPABASE_SECRET_KEY", "GEMINI_API_KEY"]
  .map((nome) => ({ nome, valore: process.env[nome] }))
  .filter((s) => s.valore && s.valore.length >= 10);

if (!existsSync(CARTELLA)) {
  console.error("✗ .next/static non trovato: esegui prima `npm run build`.");
  process.exit(1);
}
if (segreti.length === 0) {
  console.error("✗ Nessuna chiave da cercare: imposta SUPABASE_SECRET_KEY e GEMINI_API_KEY (anche finte).");
  process.exit(1);
}

function tutti(cartella) {
  return readdirSync(cartella).flatMap((n) => {
    const p = join(cartella, n);
    return statSync(p).isDirectory() ? tutti(p) : [p];
  });
}

const file = tutti(CARTELLA);
const trovati = [];
for (const f of file) {
  const testo = readFileSync(f, "utf8");
  for (const s of segreti) if (testo.includes(s.valore)) trovati.push(`${s.nome} in ${f}`);
}

if (trovati.length) {
  console.error(`✗ Chiavi segrete nel codice del browser:\n  ${trovati.join("\n  ")}`);
  process.exit(1);
}
console.log(`✓ Nessuna chiave segreta nei ${file.length} file destinati al browser.`);
