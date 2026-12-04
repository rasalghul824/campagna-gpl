import "server-only";
import { z } from "zod";

/**
 * Variabili d'ambiente SEGRETE: lette solo sul server.
 * Il file importa "server-only", quindi se per errore venisse importato
 * da un componente del browser la compilazione si ferma.
 */
const schemaEnvServer = z.object({
  // Serve solo agli script di amministrazione (creazione utenti).
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  // Servirà dalla Fase 3 (lettura delle tessere).
  GEMINI_API_KEY: z.string().min(10).optional(),
  // Facoltativo: per cambiare modello senza toccare il codice.
  GEMINI_MODEL: z.string().regex(/^[a-z0-9.-]{3,60}$/).optional(),
});

export type EnvServer = z.infer<typeof schemaEnvServer>;

export function envServer(): EnvServer {
  return schemaEnvServer.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
  });
}
