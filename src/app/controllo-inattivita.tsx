"use client";

import { useEffect } from "react";
import { MINUTI_INATTIVITA, PERCORSI_SENZA_SESSIONE } from "@/lib/instradamento";

const LIMITE_MS = MINUTI_INATTIVITA * 60_000;
/** Ogni quanto, se l'utente sta usando la pagina, si avvisa il server. */
const SEGNALE_MS = 4 * 60_000;

/**
 * Uscita automatica dopo MINUTI_INATTIVITA minuti senza toccare lo schermo.
 * Il controllo vero è sul server (proxy, cookie di attività): questa parte
 * serve a non lasciare dati a vista sul telefono e a tenere viva la
 * sessione mentre si compila un modulo senza salvare.
 */
export function ControlloInattivita() {
  useEffect(() => {
    // Il percorso si legge al momento: l'app cambia pagina senza ricaricare.
    const sorvegliata = () => !PERCORSI_SENZA_SESSIONE.includes(window.location.pathname);
    let ultima = Date.now();
    let ultimoSegnale = Date.now();

    const esci = () => window.location.replace(`/esci?motivo=inattivita`);
    const controlla = () => {
      if (sorvegliata() && Date.now() - ultima >= LIMITE_MS) esci();
    };
    const attivita = () => {
      const ora = Date.now();
      if (!sorvegliata()) {
        ultima = ora;
        return;
      }
      if (ora - ultima >= LIMITE_MS) return esci();
      ultima = ora;
      if (ora - ultimoSegnale >= SEGNALE_MS) {
        ultimoSegnale = ora;
        fetch("/salute", { cache: "no-store", credentials: "same-origin" }).catch(() => {});
      }
    };
    const visibilita = () => {
      if (document.visibilityState === "visible") controlla();
    };

    const eventi = ["pointerdown", "keydown", "input", "scroll"] as const;
    eventi.forEach((e) => window.addEventListener(e, attivita, { passive: true }));
    document.addEventListener("visibilitychange", visibilita);
    const timer = window.setInterval(controlla, 30_000);
    return () => {
      eventi.forEach((e) => window.removeEventListener(e, attivita));
      document.removeEventListener("visibilitychange", visibilita);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
