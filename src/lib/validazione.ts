import { z } from "zod";

export const schemaAccesso = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email("Email non valida")),
  password: z.string().min(8, "Password troppo corta").max(128),
});

export type DatiAccesso = z.infer<typeof schemaAccesso>;

/** Dati per creare un account (usato dallo script scripts/crea-utente.mts). */
export const schemaNuovoUtente = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Email non valida")),
  nome: z.string({ message: "Nome obbligatorio" }).trim().min(1, "Nome obbligatorio").max(80),
  ruolo: z.enum(["titolare", "dipendente"], { message: "Ruolo: titolare oppure dipendente" }),
});

/** Cambio password: almeno 10 caratteri, diversa dalla vecchia, ripetuta uguale. */
export const schemaCambioPassword = z
  .object({
    attuale: z.string().min(1, "Scrivi la password attuale").max(128),
    nuova: z
      .string()
      .min(10, "La nuova password deve avere almeno 10 caratteri")
      .max(128)
      .refine((p) => new Set(p).size >= 5, "La nuova password è troppo semplice"),
    ripeti: z.string(),
  })
  .refine((d) => d.nuova === d.ripeti, { message: "Le due password nuove non coincidono", path: ["ripeti"] })
  .refine((d) => d.nuova !== d.attuale, { message: "La nuova password deve essere diversa da quella attuale", path: ["nuova"] });
