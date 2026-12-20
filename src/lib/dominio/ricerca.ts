import { normalizzaTarga, targaAccettabile } from "./targa";
import { BONUS_EURO, SOGLIA_LITRI } from "./regole";

export const LUNGHEZZA_MIN_RICERCA = 2;

export type Ricerca =
  | { tipo: "vuota" }
  | { tipo: "troppo-corta" }
  | { tipo: "parziale"; testo: string; potrebbeEssereTarga: boolean };

/**
 * Prepara la ricerca: stessa normalizzazione della targa (niente spazi,
 * trattini, minuscole). Il risultato contiene solo lettere e cifre, quindi
 * è sicuro da usare in una ricerca "contiene" (nessun carattere speciale).
 */
export function preparaRicerca(input: string): Ricerca {
  const testo = normalizzaTarga(input);
  if (!testo) return { tipo: "vuota" };
  if (testo.length < LUNGHEZZA_MIN_RICERCA) return { tipo: "troppo-corta" };
  return { tipo: "parziale", testo, potrebbeEssereTarga: targaAccettabile(testo) };
}

export type ClienteRiepilogo = {
  targa: string;
  attiva: boolean;
  litriTotali: number;
  litriDisponibili: number;
  bonusDati: number;
  dirittoBonus: boolean;
  ultimoRifornimento: string | null;
};

export type PremioRiepilogo = { litriAlMomento: number; annullato: boolean };

export type Statistiche = {
  tessere: number;
  tessereAttive: number;
  litriTotali: number;
  premiDati: number;
  euroErogati: number;
  premiSottoSoglia: number;
  premiAnnullati: number;
  clientiConDiritto: number;
};

/** Totali della campagna per il pannello del titolare (in centesimi di litro per evitare arrotondamenti). */
export function statisticheCampagna(clienti: readonly ClienteRiepilogo[], premi: readonly PremioRiepilogo[]): Statistiche {
  const validi = premi.filter((p) => !p.annullato);
  return {
    tessere: clienti.length,
    tessereAttive: clienti.filter((c) => c.attiva).length,
    litriTotali: clienti.reduce((s, c) => s + Math.round(c.litriTotali * 100), 0) / 100,
    premiDati: validi.length,
    euroErogati: validi.length * BONUS_EURO,
    premiSottoSoglia: validi.filter((p) => Math.round(p.litriAlMomento * 100) < SOGLIA_LITRI * 100).length,
    premiAnnullati: premi.length - validi.length,
    clientiConDiritto: clienti.filter((c) => c.attiva && c.dirittoBonus).length,
  };
}

export type Ordine = "litri" | "targa" | "recenti" | "rifornimenti";

/**
 * Quanti rifornimenti validi ha ogni tessera: riceve l'id della tessera di
 * ogni riga NON annullata (una riga della scheda = un rifornimento).
 */
export function contaRifornimenti(tessereDelleRighe: readonly number[]): Map<number, number> {
  const conteggio = new Map<number, number>();
  for (const id of tessereDelleRighe) conteggio.set(id, (conteggio.get(id) ?? 0) + 1);
  return conteggio;
}

/**
 * Ordina l'elenco. "rifornimenti" è la classifica dei clienti più fedeli:
 * conta solo il numero di rifornimenti (a parità, più litri, poi la targa).
 * Negli altri ordini chi ha diritto al premio viene sempre per primo.
 */
export function ordinaClienti<T extends ClienteRiepilogo & { rifornimenti?: number }>(clienti: readonly T[], ordine: Ordine): T[] {
  return [...clienti].sort((a, b) => {
    if (ordine === "rifornimenti") {
      return (b.rifornimenti ?? 0) - (a.rifornimenti ?? 0) || b.litriTotali - a.litriTotali || a.targa.localeCompare(b.targa);
    }
    if (a.dirittoBonus !== b.dirittoBonus) return a.dirittoBonus ? -1 : 1;
    if (ordine === "targa") return a.targa.localeCompare(b.targa);
    if (ordine === "recenti") return (b.ultimoRifornimento ?? "").localeCompare(a.ultimoRifornimento ?? "");
    return b.litriDisponibili - a.litriDisponibili || a.targa.localeCompare(b.targa);
  });
}
