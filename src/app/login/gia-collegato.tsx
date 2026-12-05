import { redirect } from "next/navigation";
import { utenteCorrente } from "@/lib/server/utente";

/**
 * Chi ha già fatto l'accesso e arriva al login con una navigazione interna
 * (il proxy non lo rimanda indietro in quel caso) viene portato alla home.
 */
export async function GiaCollegato() {
  if (await utenteCorrente()) redirect("/");
  return null;
}
