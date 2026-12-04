import { io } from "next/cache";

/**
 * Controllo di funzionamento. Risponde solo "ok", senza dati e senza bisogno
 * di accesso. La funzione programmata netlify/functions/tieni-caldo.mts lo
 * chiama ogni 5 minuti nell'orario di lavoro, così il server dell'app resta
 * pronto e il primo dipendente della giornata non aspetta l'avvio.
 */
export async function GET() {
  await io(); // sempre calcolata al momento: deve svegliare il server, non una copia in cache
  return new Response("ok", { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
}
