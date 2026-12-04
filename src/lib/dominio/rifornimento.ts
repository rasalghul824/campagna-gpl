import { z } from "zod";
import { LITRI_MASSIMI_RIGA, RIGHE_PER_FOGLIO_MAX } from "./regole";

/**
 * Litri scritti all'italiana: "45,5", "45.5", " 45 ", "45,50 L".
 * Rifiuta separatori delle migliaia e più di due decimali.
 */
export function leggiLitri(valore: unknown): number | null {
  if (typeof valore === "number") return Number.isFinite(valore) ? valore : null;
  if (typeof valore !== "string") return null;
  const pulito = valore.trim().replace(/\s*l(itri)?$/i, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(pulito)) return null;
  return Number(pulito);
}

/** Data in formato AAAA-MM-GG, esistente nel calendario. */
function dataValida(valore: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valore)) return false;
  const d = new Date(`${valore}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valore;
}

/** Oggi in Italia, come AAAA-MM-GG (il server può essere in un altro fuso). */
export function oggiItalia(adesso: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(adesso);
}

export function schemaRiga(oggi: string = oggiItalia()) {
  return z.object({
    foglio: z.coerce.number().int().min(1).max(50).default(1),
    riga: z.coerce.number().int().min(1, "Numero di riga mancante").max(RIGHE_PER_FOGLIO_MAX),
    data: z
      .string()
      .refine(dataValida, "Data non valida")
      .refine((d) => d <= oggi, "La data non può essere nel futuro"),
    litri: z
      .unknown()
      .transform((v, ctx) => {
        const n = leggiLitri(v);
        if (n === null) {
          ctx.addIssue({ code: "custom", message: "Litri non validi (es. 45,5)" });
          return z.NEVER;
        }
        return n;
      })
      .pipe(
        z
          .number()
          .gt(0, "I litri devono essere più di zero")
          .max(LITRI_MASSIMI_RIGA, `Più di ${LITRI_MASSIMI_RIGA} litri in un rifornimento: controlla`),
      ),
  });
}

export type RigaRifornimento = z.infer<ReturnType<typeof schemaRiga>>;
