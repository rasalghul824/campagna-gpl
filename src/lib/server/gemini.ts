import "server-only";
import { envServer } from "@/lib/server/env";
import { SCHEMA_RISPOSTA_GEMINI, istruzioniGemini } from "@/lib/dominio/lettura";

/** Modello predefinito: veloce ed economico, adatto a estrarre dati da foto. */
export const MODELLO_PREDEFINITO = "gemini-3.5-flash-lite";
const TEMPO_MASSIMO_MS = 25_000;
export const DIMENSIONE_MASSIMA_FOTO = 900 * 1024;

export type ErroreGemini = "non-configurato" | "quota" | "chiave" | "rete" | "tempo" | "risposta" | "rifiutata";

export class LetturaNonRiuscita extends Error {
  constructor(
    readonly tipo: ErroreGemini,
    dettaglio?: string,
  ) {
    super(dettaglio ?? tipo);
  }
}

/** Messaggi per il dipendente: in ogni caso può proseguire a mano. */
export const MESSAGGI_ERRORE: Record<ErroreGemini, string> = {
  "non-configurato": "Lettura automatica non attiva. Inserisci le righe a mano.",
  quota: "Letture automatiche esaurite per oggi. Inserisci le righe a mano.",
  chiave: "Lettura automatica non disponibile (chiave non valida). Avvisa il titolare e inserisci a mano.",
  rete: "Lettura automatica non raggiungibile. Riprova o inserisci a mano.",
  tempo: "La lettura ci sta mettendo troppo. Riprova o inserisci a mano.",
  risposta: "La foto non è stata letta bene. Riprova con più luce o inserisci a mano.",
  rifiutata: "La foto non è stata accettata. Riprova o inserisci a mano.",
};

type Chiamata = typeof fetch;

/**
 * Invia la foto a Gemini e restituisce il JSON letto (non ancora controllato:
 * il controllo lo fa interpretaLettura). La foto non viene salvata da nessuna parte.
 */
export async function leggiFotoConGemini(
  foto: { dati: Uint8Array; tipo: string },
  oggi: string,
  chiamata: Chiamata = fetch,
): Promise<unknown> {
  const env = envServer();
  if (!env.GEMINI_API_KEY) throw new LetturaNonRiuscita("non-configurato");
  const modello = env.GEMINI_MODEL ?? MODELLO_PREDEFINITO;

  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), TEMPO_MASSIMO_MS);

  let risposta: Response;
  try {
    risposta = await chiamata(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modello)}:generateContent`,
      {
        method: "POST",
        signal: controllo.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: istruzioniGemini(oggi) }] },
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: foto.tipo, data: Buffer.from(foto.dati).toString("base64") } },
                { text: "Trascrivi questa tessera secondo lo schema." },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: SCHEMA_RISPOSTA_GEMINI,
          },
        }),
      },
    );
  } catch (e) {
    throw new LetturaNonRiuscita((e as Error).name === "AbortError" ? "tempo" : "rete");
  } finally {
    clearTimeout(timer);
  }

  if (risposta.status === 429) throw new LetturaNonRiuscita("quota");
  if ([400, 401, 403].includes(risposta.status)) {
    const testo = await risposta.text().catch(() => "");
    // 400 con chiave errata dice "API key"; altrimenti è la richiesta a non andare.
    throw new LetturaNonRiuscita(risposta.status === 400 && !/api key/i.test(testo) ? "rifiutata" : "chiave");
  }
  if (!risposta.ok) throw new LetturaNonRiuscita("rete", `HTTP ${risposta.status}`);

  const corpo = (await risposta.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  } | null;
  const testo = corpo?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!testo) throw new LetturaNonRiuscita("risposta", corpo?.candidates?.[0]?.finishReason);

  try {
    return JSON.parse(testo);
  } catch {
    throw new LetturaNonRiuscita("risposta", "JSON non valido");
  }
}
