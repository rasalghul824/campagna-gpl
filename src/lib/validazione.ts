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
