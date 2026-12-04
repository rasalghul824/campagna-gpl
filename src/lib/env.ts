import { z } from "zod";

/**
 * Variabili d'ambiente PUBBLICHE: finiscono anche nel browser.
 * Qui non deve mai comparire nessuna chiave segreta.
 */
const urlSupabase = z
  .string()
  .url("deve essere un indirizzo valido")
  .refine(
    (u) => u.startsWith("https://") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(u),
    "deve usare https (http è ammesso solo in locale)",
  );

export const schemaEnvPubblico = z.object({
  NEXT_PUBLIC_SUPABASE_URL: urlSupabase,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, "chiave troppo corta")
    .refine((k) => !k.startsWith("sb_secret_"), "qui va la chiave PUBBLICABILE, non quella segreta"),
});

export type EnvPubblico = z.infer<typeof schemaEnvPubblico>;

export function leggiEnvPubblico(
  sorgente: Record<string, string | undefined>,
): EnvPubblico {
  const esito = schemaEnvPubblico.safeParse(sorgente);
  if (!esito.success) {
    const dettagli = esito.error.issues
      .map((i) => `- ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Configurazione mancante o errata:\n${dettagli}`);
  }
  return esito.data;
}

/**
 * Le NEXT_PUBLIC_ vanno scritte per intero perché Next.js le sostituisca
 * nel codice del browser: per questo non si passa `process.env` intero.
 */
export function envPubblico(): EnvPubblico {
  return leggiEnvPubblico({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
