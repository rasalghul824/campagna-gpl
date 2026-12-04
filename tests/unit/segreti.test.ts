/**
 * Controlli statici sul codice: le chiavi segrete devono restare sul server.
 * Si affianca alla verifica sul pacchetto compilato (scripts/verifica-bundle.mjs).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RADICE = join(__dirname, "..", "..");
const SRC = join(RADICE, "src");
const SEGRETI = ["SUPABASE_SECRET_KEY", "GEMINI_API_KEY", "SERVICE_ROLE"];

function fileSorgente(cartella: string): string[] {
  return readdirSync(cartella).flatMap((nome) => {
    const percorso = join(cartella, nome);
    if (statSync(percorso).isDirectory()) return fileSorgente(percorso);
    return /\.(ts|tsx)$/.test(nome) ? [percorso] : [];
  });
}

const file = fileSorgente(SRC).map((p) => ({
  nome: relative(RADICE, p),
  testo: readFileSync(p, "utf8"),
}));

describe("chiavi segrete", () => {
  it("compaiono solo in file marcati server-only", () => {
    const violazioni = file
      .filter((f) => SEGRETI.some((s) => f.testo.includes(s)))
      .filter((f) => !f.testo.includes('import "server-only"'))
      .map((f) => f.nome);
    expect(violazioni).toEqual([]);
  });

  it("nessun componente del browser importa codice del server", () => {
    const violazioni = file
      .filter((f) => /^["']use client["']/.test(f.testo.trimStart()))
      .filter((f) => /from ["']@\/lib\/server\//.test(f.testo))
      .map((f) => f.nome);
    expect(violazioni).toEqual([]);
  });

  it("nessuna variabile NEXT_PUBLIC_ contiene parole da segreto", () => {
    const sospette = file.flatMap((f) =>
      [...f.testo.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)]
        .map((m) => m[0])
        .filter((n) => /SECRET|SERVICE|GEMINI|PASSWORD|TOKEN/.test(n)),
    );
    expect(sospette).toEqual([]);
  });

  it("tutti i file in src/lib/server sono marcati server-only", () => {
    const mancanti = file
      .filter((f) => f.nome.startsWith(join("src", "lib", "server")))
      .filter((f) => !f.testo.includes('import "server-only"'))
      .map((f) => f.nome);
    expect(mancanti).toEqual([]);
  });

  it("il file .env.local non è nel repository", () => {
    const gitignore = readFileSync(join(RADICE, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\.env\*?$/m);
  });
});

describe("nessuna chiave vera nel repository", () => {
  const CHIAVE_VERA = /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{40,}|sb_secret_(?!FINTA)[0-9A-Za-z_-]{20,}/;

  it(".env.example contiene solo valori di esempio", () => {
    const righe = readFileSync(join(RADICE, ".env.example"), "utf8")
      .split("\n")
      .filter((r) => /^[A-Z_]+=/.test(r));
    for (const r of righe) {
      const valore = r.slice(r.indexOf("=") + 1).trim();
      expect(valore === "" || /x{4}/.test(valore), r.split("=")[0]).toBe(true);
    }
  });

  it("nessun file del progetto contiene una chiave vera", () => {
    const daControllare = [
      ...file,
      ...[".env.example", "README.md", ".github/workflows/ci.yml"].map((n) => ({
        nome: n,
        testo: readFileSync(join(RADICE, n), "utf8"),
      })),
    ];
    const sospetti = daControllare.filter((f) => CHIAVE_VERA.test(f.testo)).map((f) => f.nome);
    expect(sospetti).toEqual([]);
  });
});
