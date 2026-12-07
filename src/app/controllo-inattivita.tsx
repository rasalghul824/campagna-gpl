"use client";

import { useEffect } from "react";
import { MINUTI_INATTIVITA, PERCORSI_SENZA_SESSIONE, PERCORSO_SESSIONE } from "@/lib/instradamento";
import { MINUTI_SEGNALE } from "@/lib/sessione";

const LIMITE_MS = MINUTI_INATTIVITA * 60_000;
const SEGNALE_MS = MINUTI_SEGNALE * 60_000;

/**
 * Tiene viva la sessione mentre si lavora e la chiude dopo
 * MINUTI_INATTIVITA minuti senza toccare lo schermo.
 * - All'apertura della pagina e ogni MINUTI_SEGNALE minuti di attività
 *   avvisa il server (/sessione), che rinnova il token in anticipo.
 * - Allo scadere porta a /esci; il server comunque non accetta una
 *   sessione ferma da troppo (controllo in src/lib/server/utente.ts).
 */
export function ControlloInattivita() {
  useEffect(() => {
    // Il percorso si legge al momento: l'app cambia pagina senza ricaricare.
    const sorvegliata = () => !PERCORSI_SENZA_SESSIONE.includes(window.location.pathname);
    let ultima = Date.now();
    let ultimoSegnale = 0;

    const esci = () => window.location.replace("/esci?motivo=inattivita");

    const segnale = () => {
      ultimoSegnale = Date.now();
      fetch(PERCORSO_SESSIONE, { method: "POST", cache: "no-store", credentials: "same-origin" })
        .then(async (r) => {
          if (r.status !== 401 || !sorvegliata()) return;
          const corpo = (await r.json().catch(() => ({}))) as { motivo?: string };
          window.location.replace(corpo.motivo === "inattivita" ? "/login?motivo=inattivita" : "/login");
        })
        .catch(() => {}); // senza rete: si riprova al prossimo segnale
    };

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
      if (ora - ultimoSegnale >= SEGNALE_MS) segnale();
    };
    const visibilita = () => {
      if (document.visibilityState === "visible") controlla();
    };

    if (sorvegliata()) segnale();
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
