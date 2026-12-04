/**
 * Targhe: la targa normalizzata è il codice univoco del cliente.
 * "ab 123 cd", "AB-123-CD" e "AB123CD" sono la stessa targa.
 */

/** Maiuscole, solo lettere e cifre. Restituisce "" se non resta nulla. */
export function normalizzaTarga(valore: string): string {
  return valore
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Formato accettato dal database: 4–10 lettere/cifre (comprende targhe estere e vecchie). */
export function targaAccettabile(normalizzata: string): boolean {
  return /^[A-Z0-9]{4,10}$/.test(normalizzata);
}

/**
 * Formato italiano attuale (dal 1994): due lettere, tre cifre, due lettere.
 * Le lettere I, O, Q, U non si usano. Serve per un avviso, non per bloccare.
 */
export function targaItalianaStandard(normalizzata: string): boolean {
  return /^[A-HJ-NPR-TV-Z]{2}\d{3}[A-HJ-NPR-TV-Z]{2}$/.test(normalizzata);
}

export type EsitoTarga =
  | { valida: true; targa: string; avviso: string | null }
  | { valida: false; errore: string };

export function controllaTarga(valore: string): EsitoTarga {
  const targa = normalizzaTarga(valore);
  if (!targa) return { valida: false, errore: "Inserisci la targa" };
  if (!targaAccettabile(targa)) return { valida: false, errore: "Targa non valida (4–10 lettere o cifre)" };
  return {
    valida: true,
    targa,
    avviso: targaItalianaStandard(targa) ? null : "Formato diverso da AB123CD: controlla che sia giusta",
  };
}
