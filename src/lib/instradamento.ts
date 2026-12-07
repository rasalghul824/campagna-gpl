/**
 * Regole di instradamento: quali pagine sono aperte a tutti, dove mandare
 * chi non ha fatto l'accesso. Funzioni pure, testate in tests/unit.
 */

export type Ruolo = "titolare" | "dipendente";

const PERCORSI_PUBBLICI = ["/login"] as const;

/**
 * Uscita forzata: usata quando la sessione è valida ma l'account non è più
 * abilitato (disattivato o senza profilo). Aperta a tutti, così non si crea
 * un giro infinito tra "/" e "/login".
 */
export const PERCORSO_USCITA = "/esci";

/** Controllo di funzionamento: risponde solo "ok", senza dati. Usato per tenere l'app pronta. */
export const PERCORSO_SALUTE = "/salute";

/** Rinnovo della sessione e segnale di attività (chiamato dal browser). */
export const PERCORSO_SESSIONE = "/sessione";

/** Seconda verifica del titolare (codice dell'app di autenticazione). */
export const PERCORSO_VERIFICA = "/verifica";

/** Pagine dove non c'è (ancora) una sessione da sorvegliare per inattività. */
export const PERCORSI_SENZA_SESSIONE: readonly string[] = ["/login", PERCORSO_USCITA];

/** Dopo quanti minuti senza usare l'app si viene fatti uscire (controllo nel browser). */
export const MINUTI_INATTIVITA = 20;

/**
 * Limite controllato dal server. Un po' più largo di quello del browser:
 * il server sa dell'attività solo dal segnale periodico (ogni 4 minuti),
 * quindi la sua informazione può essere qualche minuto indietro.
 */
export const MINUTI_INATTIVITA_SERVER = MINUTI_INATTIVITA + 5;

/** Cookie con l'ora dell'ultima attività (lo legge e lo scrive solo il server). */
export const COOKIE_ATTIVITA = "campagna_attivita";

/**
 * La sessione è scaduta per inattività? `valore` è il cookie di attività
 * (millisecondi), scritto all'accesso e a ogni richiesta dell'utente.
 * Senza cookie, o con un valore non valido o nel futuro, si considera
 * scaduta: meglio un accesso in più che una sessione aperta per sempre.
 */
export function inattivitaScaduta(valore: string | undefined, ora: number, minuti = MINUTI_INATTIVITA): boolean {
  if (valore === undefined) return true;
  if (!/^\d{1,15}$/.test(valore)) return true;
  const ultima = Number(valore);
  if (ultima > ora + 60_000) return true;
  return ora - ultima >= minuti * 60_000;
}

/** Opzioni del cookie di attività: dura a lungo, è il suo contenuto a dire se è scaduto. */
export const DURATA_COOKIE_ATTIVITA_S = 60 * 60 * 24 * 30;

/** Motivi ammessi nel messaggio della pagina di login. */
export type MotivoUscita = "non-abilitato" | "inattivita";
export function motivoUscita(valore: string | null | undefined): MotivoUscita {
  return valore === "inattivita" ? "inattivita" : "non-abilitato";
}

export function percorsoPubblico(pathname: string): boolean {
  return PERCORSI_PUBBLICI.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Aree riservate e ruoli ammessi. Tutto il resto richiede solo l'accesso. */
const AREE: { prefisso: string; ruoli: readonly Ruolo[] }[] = [
  { prefisso: "/titolare", ruoli: ["titolare"] },
];

export function ruoloAmmesso(pathname: string, ruolo: Ruolo | null): boolean {
  if (percorsoPubblico(pathname)) return true;
  if (!ruolo) return false;
  const area = AREE.find((a) => pathname === a.prefisso || pathname.startsWith(`${a.prefisso}/`));
  return area ? area.ruoli.includes(ruolo) : true;
}

/**
 * Destinazione dopo l'accesso, presa dal parametro ?da=.
 * Accetta solo percorsi interni: evita che un link costruito ad arte
 * porti l'utente su un altro sito dopo il login.
 */
export function destinazioneSicura(valore: unknown): string {
  if (typeof valore !== "string") return "/";
  if (!valore.startsWith("/") || valore.startsWith("//") || valore.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f]/.test(valore)) return "/";
  const percorso = valore.split("?")[0];
  if (
    percorsoPubblico(percorso) ||
    percorso === PERCORSO_USCITA ||
    percorso === PERCORSO_SALUTE ||
    percorso === PERCORSO_SESSIONE ||
    percorso === PERCORSO_VERIFICA
  )
    return "/";
  return valore.length > 200 ? "/" : valore;
}
