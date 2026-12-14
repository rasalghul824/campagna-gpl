import { describe, expect, it } from "vitest";
import {
  confermaEliminazione,
  leggiNumeroTessera,
  puoModificareTessera,
  validaCorrezione,
} from "@/lib/dominio/correzione";

const attuale = { targa: "AB123DC", numero: null, nota: null };
const modulo = (extra: Partial<Record<"targa" | "numero" | "nota" | "motivo", unknown>> = {}) => ({
  targa: "AB123DC",
  numero: "",
  nota: "",
  motivo: "errore di battitura",
  ...extra,
});

describe("numero della tessera", () => {
  it("vuoto = nessun numero; solo cifre, non zero", () => {
    expect(leggiNumeroTessera("")).toEqual({ ok: true, numero: null });
    expect(leggiNumeroTessera(null)).toEqual({ ok: true, numero: null });
    expect(leggiNumeroTessera(" 42 ")).toEqual({ ok: true, numero: 42 });
    for (const v of ["0", "-3", "4.5", "abc", "1234567890"]) expect(leggiNumeroTessera(v).ok, v).toBe(false);
  });
});

describe("correzione della tessera", () => {
  it("normalizza la nuova targa e segnala che cambia", () => {
    const esito = validaCorrezione(attuale, modulo({ targa: "ab 123-cd" }));
    expect(esito).toEqual({
      valida: true,
      dati: { targa: "AB123CD", numero: null, nota: null },
      motivo: "errore di battitura",
      avviso: null,
      cambiaTarga: true,
    });
  });

  it("avvisa (senza bloccare) se la targa non ha il formato italiano", () => {
    const esito = validaCorrezione(attuale, modulo({ targa: "ZH12345" }));
    expect(esito.valida && esito.avviso).toMatch(/Formato diverso/);
  });

  it("rifiuta targa non valida, numero non valido, nota troppo lunga", () => {
    expect(validaCorrezione(attuale, modulo({ targa: "X1" }))).toMatchObject({ valida: false });
    expect(validaCorrezione(attuale, modulo({ targa: "" }))).toMatchObject({ valida: false, errore: "Inserisci la targa" });
    expect(validaCorrezione(attuale, modulo({ numero: "0" }))).toMatchObject({ errore: "Numero tessera non valido" });
    expect(validaCorrezione(attuale, modulo({ nota: "x".repeat(201) }))).toMatchObject({ valida: false });
  });

  it("senza cambiamenti non c'è nulla da salvare (spazi e maiuscole non contano)", () => {
    expect(validaCorrezione(attuale, modulo({ targa: "ab 123 dc", nota: "   " }))).toEqual({
      valida: false,
      errore: "Nessuna modifica da salvare",
    });
    const conNota = { targa: "AB123DC", numero: 5, nota: "furgone" };
    expect(validaCorrezione(conNota, modulo({ numero: "5", nota: " furgone " }))).toMatchObject({ valida: false });
    // Togliere numero o nota è una modifica.
    expect(validaCorrezione(conNota, modulo({ numero: "", nota: "furgone" }))).toMatchObject({ valida: true });
    expect(validaCorrezione(conNota, modulo({ numero: "5", nota: "" }))).toMatchObject({ valida: true });
  });

  it("il motivo è obbligatorio", () => {
    expect(validaCorrezione(attuale, modulo({ targa: "AB123CD", motivo: " a " }))).toMatchObject({ valida: false });
    expect(validaCorrezione(attuale, modulo({ targa: "AB123CD", motivo: undefined }))).toMatchObject({ valida: false });
  });

  it("cambiare solo numero o nota non cambia la targa", () => {
    const esito = validaCorrezione(attuale, modulo({ numero: "12", nota: "cliente  della  ditta" }));
    expect(esito).toMatchObject({
      valida: true,
      cambiaTarga: false,
      dati: { targa: "AB123DC", numero: 12, nota: "cliente della ditta" },
    });
  });
});

describe("eliminazione", () => {
  it("si conferma riscrivendo la targa (spazi e minuscole ammessi)", () => {
    expect(confermaEliminazione("AB123CD", "ab 123 cd")).toBe(true);
    expect(confermaEliminazione("AB123CD", "AB123CC")).toBe(false);
    expect(confermaEliminazione("AB123CD", "")).toBe(false);
    expect(confermaEliminazione("AB123CD", null)).toBe(false);
  });

  it("il titolare sempre; gli altri solo con la tessera vuota", () => {
    expect(puoModificareTessera("titolare", 10, 2)).toBe(true);
    expect(puoModificareTessera("dipendente", 0, 0)).toBe(true);
    expect(puoModificareTessera("dipendente", 1, 0)).toBe(false);
    expect(puoModificareTessera("dipendente", 0, 1)).toBe(false);
  });
});
