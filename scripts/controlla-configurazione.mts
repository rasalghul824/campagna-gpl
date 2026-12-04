/**
 * Controlla che il file .env.local sia al posto giusto e compilato bene.
 *
 *   npm run controlla-config
 *
 * Non stampa mai le chiavi: mostra solo i primi caratteri.
 * Con --prova-gemini fa anche una chiamata di prova a Gemini (gratuita).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const radice = process.cwd();
const file = join(radice, ".env.local");
let errori = 0;

function ok(msg: string) {
  console.log(`  ✓ ${msg}`);
}
function ko(msg: string) {
  console.log(`  ✗ ${msg}`);
  errori++;
}
function nascondi(v: string) {
  return `${v.slice(0, Math.min(8, v.length))}…`;
}

console.log("\nControllo configurazione\n");

if (!existsSync(file)) {
  ko(`Manca il file .env.local nella cartella del progetto (${radice}).`);
  console.log("    Copia .env.example, rinominalo .env.local e inserisci le chiavi.\n");
  process.exit(1);
}
ok(".env.local trovato");

const gitignore = existsSync(join(radice, ".gitignore")) ? readFileSync(join(radice, ".gitignore"), "utf8") : "";
if (/^\.env\*?$/m.test(gitignore)) ok(".env.local è escluso da GitHub");
else ko(".gitignore non esclude .env.local: NON fare commit finché non è sistemato");

type Controllo = { nome: string; obbligatoria: boolean; formato: RegExp; esempio: string };
const controlli: Controllo[] = [
  { nome: "NEXT_PUBLIC_SUPABASE_URL", obbligatoria: true, formato: /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/, esempio: "https://xxxx.supabase.co" },
  { nome: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", obbligatoria: true, formato: /^sb_publishable_\S{10,}$/, esempio: "sb_publishable_…" },
  { nome: "SUPABASE_SECRET_KEY", obbligatoria: false, formato: /^sb_secret_\S{10,}$/, esempio: "sb_secret_…" },
  // Google usa due formati: il classico "AIza…" e il più recente "AQ.…".
  { nome: "GEMINI_API_KEY", obbligatoria: false, formato: /^(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{20,})$/, esempio: "AIza… oppure AQ.…" },
];

for (const c of controlli) {
  const valore = (process.env[c.nome] ?? "").trim();
  if (!valore || valore.includes("xxxx")) {
    if (c.obbligatoria) ko(`${c.nome}: vuota (deve essere tipo ${c.esempio})`);
    else console.log(`  · ${c.nome}: non ancora inserita`);
    continue;
  }
  if (/^["'].*["']$/.test(valore) || /\s/.test(valore)) {
    ko(`${c.nome}: togli virgolette o spazi`);
  } else if (!c.formato.test(valore)) {
    ko(`${c.nome}: formato inatteso (${nascondi(valore)}), deve essere tipo ${c.esempio}`);
  } else {
    ok(`${c.nome}: ${nascondi(valore)}`);
  }
}

const pubblicabile = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
if (pubblicabile.startsWith("sb_secret_")) ko("Hai messo la chiave SEGRETA al posto di quella pubblicabile!");

if (process.argv.includes("--prova-gemini")) {
  const chiave = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!chiave) {
    ko("Prova Gemini: manca GEMINI_API_KEY");
  } else {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
        headers: { "x-goog-api-key": chiave },
      });
      if (!r.ok) {
        ko(`Gemini ha rifiutato la chiave (codice ${r.status})`);
      } else {
        ok("Gemini risponde: la chiave funziona");
        const modello = (process.env.GEMINI_MODEL ?? "").trim() || "gemini-3.5-flash-lite";
        const elenco = ((await r.json()) as { models?: { name: string }[] }).models ?? [];
        if (elenco.some((m) => m.name === `models/${modello}`)) ok(`Modello ${modello} disponibile`);
        else {
          const flash = elenco.map((m) => m.name.replace("models/", "")).filter((n) => /flash/.test(n)).slice(0, 8);
          ko(`Modello ${modello} non disponibile per questa chiave. Disponibili: ${flash.join(", ") || "nessun flash"}`);
          console.log("    Scegline uno e mettilo in GEMINI_MODEL= nel file .env.local");
        }
      }
    } catch (e) {
      ko(`Gemini non raggiungibile: ${(e as Error).message}`);
    }
  }
}

console.log(errori ? `\n${errori} problema/i da sistemare.\n` : "\nTutto a posto.\n");
process.exit(errori ? 1 : 0);
