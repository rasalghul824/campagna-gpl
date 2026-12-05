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
  if (percorsoPubblico(percorso) || percorso === PERCORSO_USCITA || percorso === PERCORSO_SALUTE) return "/";
  return valore.length > 200 ? "/" : valore;
}

/**
 * Il proxy può rispondere con un redirect solo quando il browser carica una
 * pagina intera (GET normale). Le richieste interne di Next.js — azioni del
 * server (POST con intestazione Next-Action), navigazioni e precaricamenti
 * (intestazione RSC) — si aspettano una risposta in un formato speciale:
 * un redirect 307 al loro posto fa comparire "This page couldn't load".
 * Per quelle il controllo lo fanno la pagina o l'azione stessa
 * (richiediUtente), con un redirect che il navigatore di Next.js capisce.
 */
export function navigazioneCompleta(metodo: string, intestazioni: { get(nome: string): string | null }): boolean {
  if (metodo !== "GET" && metodo !== "HEAD") return false;
  if (intestazioni.get("next-action") !== null) return false;
  if (intestazioni.get("rsc") !== null) return false;
  if (intestazioni.get("next-router-prefetch") !== null) return false;
  return true;
}

/** Cosa fare con una richiesta, in base al fatto che l'utente abbia fatto l'accesso. */
export function decidiAccesso(
  pathname: string,
  search: string,
  autenticato: boolean,
  paginaIntera = true,
): { tipo: "prosegui" } | { tipo: "redirect"; verso: string } {
  if (!paginaIntera) return { tipo: "prosegui" };
  if (pathname === PERCORSO_USCITA || pathname === PERCORSO_SALUTE) return { tipo: "prosegui" };
  if (percorsoPubblico(pathname)) {
    return autenticato ? { tipo: "redirect", verso: "/" } : { tipo: "prosegui" };
  }
  if (autenticato) return { tipo: "prosegui" };
  const da = destinazioneSicura(`${pathname}${search}`);
  return {
    tipo: "redirect",
    verso: da === "/" ? "/login" : `/login?da=${encodeURIComponent(da)}`,
  };
}
