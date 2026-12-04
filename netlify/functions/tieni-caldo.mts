/**
 * Tiene "caldo" il server dell'app: senza visite per qualche minuto Netlify lo
 * spegne, e la visita successiva aspetta 1–5 secondi che si riavvii.
 * Ogni 5 minuti dalle 5 alle 21 UTC (6–22 in Italia con l'ora solare,
 * 7–23 con l'ora legale) chiama /salute, che non legge né scrive dati.
 * Le funzioni programmate girano solo sulla versione pubblicata del sito.
 */
async function tieniCaldo() {
  const sito = process.env.URL; // indirizzo principale del sito, fornito da Netlify
  if (!sito) {
    console.error("[tieni-caldo] indirizzo del sito (URL) non disponibile");
    return;
  }
  const inizio = Date.now();
  try {
    const risposta = await fetch(`${sito}/salute`, { headers: { "cache-control": "no-cache" } });
    console.log(`[tieni-caldo] ${risposta.status} in ${Date.now() - inizio} ms`);
  } catch (e) {
    console.error(`[tieni-caldo] non raggiungibile: ${(e as Error).message}`);
  }
}

export default tieniCaldo;

export const config = { schedule: "*/5 5-21 * * *" };
