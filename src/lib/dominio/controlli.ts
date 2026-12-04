import { leggiLitri } from "./rifornimento";
import type { RigaEsistente } from "./inserimento";

/**
 * Controlli di coerenza (Fase 4). Non bloccano mai: producono avvisi che il
 * dipendente vede prima di salvare. Funzioni pure, usate sia nella lettura
 * della foto sia nel modulo a mano (anche mentre si scrive).
 */

export type RigaDaControllare = { foglio: string; riga: string; data: string; litri: string };

export type EsitoControlli = {
  /** Avvisi per riga del modulo (indice da 0). */
  perRiga: Map<number, string[]>;
  /** Avvisi generali (es. righe mancanti). */
  generali: string[];
};

type Punto = { foglio: number; riga: number; data: string; litri: number | null; indice: number | null };

const fmtData = (iso: string) => {
  const [a, m, g] = iso.split("-");
  return `${g}/${m}/${a.slice(2)}`;
};

export function controllaCoerenza(
  nuove: readonly RigaDaControllare[],
  esistenti: readonly RigaEsistente[],
  opzioni: { inizioCampagna?: string | null } = {},
): EsitoControlli {
  const perRiga = new Map<number, string[]>();
  const aggiungi = (i: number, testo: string) => perRiga.set(i, [...(perRiga.get(i) ?? []), testo]);

  const punti: Punto[] = [
    ...esistenti
      .filter((e) => !e.annullato && e.data)
      .map((e) => ({ foglio: e.foglio, riga: e.riga, data: e.data!, litri: e.litri ?? null, indice: null })),
    ...nuove
      .map((n, indice) => ({
        foglio: Number(n.foglio),
        riga: Number(n.riga),
        data: n.data,
        litri: leggiLitri(n.litri),
        indice,
      }))
      .filter((p) => Number.isInteger(p.foglio) && Number.isInteger(p.riga) && p.riga > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.data)),
  ].sort((a, b) => a.foglio - b.foglio || a.riga - b.riga);

  for (let k = 0; k < punti.length; k++) {
    const p = punti[k];
    if (p.indice === null) continue;

    if (opzioni.inizioCampagna && p.data < opzioni.inizioCampagna) {
      aggiungi(p.indice, `data prima dell'inizio della campagna (${fmtData(opzioni.inizioCampagna)})`);
    }

    // Riga precedente sullo stesso foglio.
    const prec = k > 0 && punti[k - 1].foglio === p.foglio ? punti[k - 1] : null;
    if (prec && prec.riga !== p.riga) {
      if (prec.data > p.data) {
        aggiungi(p.indice, `data precedente alla riga ${prec.riga} (${fmtData(prec.data)})`);
      }
      if (prec.data === p.data && prec.litri !== null && prec.litri === p.litri) {
        aggiungi(p.indice, `uguale alla riga ${prec.riga}: scritta due volte?`);
      }
    }
  }

  // Righe saltate: tra l'ultima registrata e le nuove, sullo stesso foglio.
  const generali: string[] = [];
  const fogli = new Set(nuove.map((n) => Number(n.foglio)).filter(Number.isInteger));
  for (const foglio of fogli) {
    const sulFoglio = punti.filter((p) => p.foglio === foglio);
    const occupate = new Set(sulFoglio.map((p) => p.riga));
    const nuoveQui = sulFoglio.filter((p) => p.indice !== null).map((p) => p.riga);
    if (nuoveQui.length === 0) continue;
    const ultimaRegistrata = Math.max(0, ...sulFoglio.filter((p) => p.indice === null).map((p) => p.riga));
    const massima = Math.max(...nuoveQui);
    const mancanti: number[] = [];
    for (let r = ultimaRegistrata + 1; r < massima; r++) if (!occupate.has(r)) mancanti.push(r);
    if (mancanti.length) {
      generali.push(
        `${mancanti.length === 1 ? "Manca la riga" : "Mancano le righe"} ${intervalli(mancanti)}${
          fogli.size > 1 ? ` del foglio ${foglio}` : ""
        }: sono vuote sulla scheda o non sono state lette?`,
      );
    }
  }

  return { perRiga, generali };
}

/** [4,5,6,9] → "4–6, 9" */
function intervalli(numeri: number[]): string {
  const parti: string[] = [];
  let inizio = numeri[0];
  let prec = numeri[0];
  for (const n of [...numeri.slice(1), Number.NaN]) {
    if (n === prec + 1) {
      prec = n;
      continue;
    }
    parti.push(inizio === prec ? `${inizio}` : `${inizio}–${prec}`);
    inizio = prec = n;
  }
  return parti.join(", ");
}

export type Differenza = {
  foglio: number;
  riga: number;
  registrata: { data: string; litri: number };
  foto: { data: string | null; litri: number | null };
};

/**
 * Righe già registrate che sulla foto risultano diverse (litri o data):
 * possibile correzione a penna sulla scheda dopo la registrazione.
 * Si confrontano solo valori letti con sicurezza.
 */
export function trovaDifferenze(
  lette: readonly { riga: number; data: string | null; litri: string | number | null; incerta: boolean }[],
  esistenti: readonly RigaEsistente[],
  foglio: number,
): Differenza[] {
  const registrate = new Map(
    esistenti
      .filter((e) => !e.annullato && e.foglio === foglio && e.data && e.litri !== undefined)
      .map((e) => [e.riga, { data: e.data!, litri: e.litri! }]),
  );
  const differenze: Differenza[] = [];
  for (const r of lette) {
    if (r.incerta) continue;
    const reg = registrate.get(r.riga);
    if (!reg) continue;
    const litri = r.litri === null ? null : leggiLitri(typeof r.litri === "number" ? r.litri : String(r.litri).trim());
    const litriDiversi = litri !== null && Math.round(litri * 100) !== Math.round(reg.litri * 100);
    const dataDiversa = r.data !== null && /^\d{4}-\d{2}-\d{2}$/.test(r.data) && r.data !== reg.data;
    if (litriDiversi || dataDiversa) {
      differenze.push({ foglio, riga: r.riga, registrata: reg, foto: { data: r.data, litri } });
    }
  }
  return differenze;
}

export function descriviDifferenza(d: Differenza): string {
  const parti: string[] = [];
  if (d.foto.litri !== null && Math.round(d.foto.litri * 100) !== Math.round(d.registrata.litri * 100)) {
    parti.push(`registrati ${String(d.registrata.litri).replace(".", ",")} L, sulla scheda ${String(d.foto.litri).replace(".", ",")} L`);
  }
  if (d.foto.data && d.foto.data !== d.registrata.data) {
    parti.push(`data registrata ${fmtData(d.registrata.data)}, sulla scheda ${fmtData(d.foto.data)}`);
  }
  return `Riga ${d.riga}: ${parti.join("; ")}`;
}
