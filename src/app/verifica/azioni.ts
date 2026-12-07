"use server";

import { redirect } from "next/navigation";
import { PERCORSO_SESSIONE, PERCORSO_USCITA, destinazioneSicura } from "@/lib/instradamento";
import { creaClientServer } from "@/lib/server/supabase";
import { statoAccesso } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";
import { segnaAttivita } from "@/lib/server/attivita";

export type StatoVerifica = { errore: string | null };

const CODICE_ERRATO = "Codice non valido o scaduto. Controlla l'app e riprova.";

/** Solo chi ha inserito la password del titolare e deve ancora dare il codice. */
async function richiediVerificaInCorso() {
  const s = await statoAccesso();
  if (s.stato === "anonimo") redirect("/login");
  if (s.stato === "inattivo") redirect(`${PERCORSO_USCITA}?motivo=inattivita`);
  if (s.stato === "da-rinnovare") redirect(PERCORSO_SESSIONE);
  if (s.stato === "non-abilitato") redirect(PERCORSO_USCITA);
  if (s.stato === "ok") redirect("/");
  return s.utente;
}

function codiceValido(v: FormDataEntryValue | null): string | null {
  const codice = typeof v === "string" ? v.replace(/\s/g, "") : "";
  return /^\d{6}$/.test(codice) ? codice : null;
}

async function fattoreAttivo() {
  const supabase = await creaClientServer();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(`Lettura verifica non riuscita: ${error.message}`);
  return { supabase, attivo: data.totp.find((f) => f.status === "verified") ?? null, tutti: data.all };
}

/** Accesso del titolare: codice a 6 cifre dell'app di autenticazione. */
export async function verificaCodice(_prec: StatoVerifica, form: FormData): Promise<StatoVerifica> {
  await richiediVerificaInCorso();
  const codice = codiceValido(form.get("codice"));
  if (!codice) return { errore: "Inserisci le 6 cifre mostrate dall'app." };

  const { supabase, attivo } = await fattoreAttivo();
  if (!attivo) return { errore: "La verifica in due passaggi non è ancora configurata. Ricarica la pagina." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: attivo.id, code: codice });
  if (error) {
    return { errore: error.status === 429 ? "Troppi tentativi. Riprova tra qualche minuto." : CODICE_ERRATO };
  }

  await segnaAttivita();
  await registraAttivita("accesso", { verifica: "due_passaggi" });
  redirect(destinazioneSicura(form.get("da")));
}

export type NuovaConfigurazione =
  | { ok: true; idFattore: string; qr: string; segreto: string }
  | { ok: false; errore: string };

/**
 * Prima configurazione: crea il collegamento con l'app di autenticazione e
 * restituisce il QR da inquadrare. Possibile solo finché il titolare non ne
 * ha già uno attivo (dopo, Supabase stesso lo vieterebbe senza il codice).
 */
export async function iniziaConfigurazione(): Promise<NuovaConfigurazione> {
  await richiediVerificaInCorso();
  const { supabase, attivo, tutti } = await fattoreAttivo();
  if (attivo) return { ok: false, errore: "La verifica è già configurata: inserisci il codice." };

  // Toglie i tentativi di configurazione lasciati a metà.
  for (const f of tutti.filter((f) => f.status !== "verified")) {
    await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Campagna GPL ${new Date().toISOString().slice(0, 10)} ${Date.now() % 100000}`,
  });
  if (error || !data.totp.qr_code.startsWith("data:image/svg+xml")) {
    console.error(`[verifica] configurazione non riuscita: ${error?.message ?? "QR non valido"}`);
    return { ok: false, errore: "Configurazione non riuscita. Riprova tra poco." };
  }
  return { ok: true, idFattore: data.id, qr: data.totp.qr_code, segreto: data.totp.secret };
}

/** Conferma la prima configurazione con il primo codice generato dall'app. */
export async function confermaConfigurazione(_prec: StatoVerifica, form: FormData): Promise<StatoVerifica> {
  await richiediVerificaInCorso();
  const codice = codiceValido(form.get("codice"));
  if (!codice) return { errore: "Inserisci le 6 cifre mostrate dall'app." };
  const idFattore = form.get("idFattore");
  if (typeof idFattore !== "string" || !/^[0-9a-f-]{36}$/i.test(idFattore)) {
    return { errore: "Configurazione non valida. Ricarica la pagina." };
  }

  const supabase = await creaClientServer();
  // Supabase accetta solo fattori di questo utente: un id altrui viene rifiutato.
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: idFattore, code: codice });
  if (error) return { errore: CODICE_ERRATO };

  await segnaAttivita();
  await registraAttivita("verifica_attivata");
  await registraAttivita("accesso", { verifica: "due_passaggi" });
  redirect(destinazioneSicura(form.get("da")));
}
