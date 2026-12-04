/**
 * File CSV pensati per Excel in italiano: separatore ";" e virgola decimale,
 * con il segno BOM iniziale perché Excel riconosca le lettere accentate.
 * Le celle che iniziano con = + - @ vengono neutralizzate: Excel le
 * eseguirebbe come formule (rischio noto come "CSV injection").
 */

export type Colonna<T> = { titolo: string; valore: (riga: T) => string | number | boolean | null | undefined };

const BOM = "﻿";

export function cellaCsv(valore: string | number | boolean | null | undefined): string {
  if (valore === null || valore === undefined) return "";
  let testo: string;
  if (typeof valore === "number") {
    testo = Number.isFinite(valore) ? String(valore).replace(".", ",") : "";
  } else if (typeof valore === "boolean") {
    testo = valore ? "sì" : "no";
  } else {
    testo = valore;
    if (/^[=+\-@\t\r]/.test(testo)) testo = `'${testo}`;
  }
  return /[";\n\r]/.test(testo) ? `"${testo.replace(/"/g, '""')}"` : testo;
}

export function creaCsv<T>(righe: readonly T[], colonne: readonly Colonna<T>[]): string {
  const intestazione = colonne.map((c) => cellaCsv(c.titolo)).join(";");
  const corpo = righe.map((r) => colonne.map((c) => cellaCsv(c.valore(r))).join(";"));
  return BOM + [intestazione, ...corpo].join("\r\n") + "\r\n";
}
