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

/** Cosa fare con una richiesta, in base al fatto che l'utente abbia fatto l'accesso. */
export function decidiAccesso(
  pathname: string,
  search: string,
  autenticato: boolean,
): { tipo: "prosegui" } | { tipo: "redirect"; verso: string } {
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
