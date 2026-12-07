import { describe, expect, it } from "vitest";
import {
  MINUTI_INATTIVITA,
  destinazioneSicura,
  inattivitaScaduta,
  motivoUscita,
  percorsoPubblico,
  ruoloAmmesso,
} from "@/lib/instradamento";

describe("percorsoPubblico", () => {
  it("solo la pagina di accesso è pubblica", () => {
    expect(percorsoPubblico("/login")).toBe(true);
    expect(percorsoPubblico("/")).toBe(false);
    expect(percorsoPubblico("/titolare")).toBe(false);
    expect(percorsoPubblico("/loginx")).toBe(false);
  });
});

describe("ruoloAmmesso", () => {
  it("l'area titolare è solo per il titolare", () => {
    expect(ruoloAmmesso("/titolare", "titolare")).toBe(true);
    expect(ruoloAmmesso("/titolare", "dipendente")).toBe(false);
    expect(ruoloAmmesso("/titolare/utenti", "dipendente")).toBe(false);
  });

  it("le altre pagine sono per tutto il personale, ma non per chi non ha ruolo", () => {
    expect(ruoloAmmesso("/", "dipendente")).toBe(true);
    expect(ruoloAmmesso("/", null)).toBe(false);
    expect(ruoloAmmesso("/titolarex", "dipendente")).toBe(true);
  });
});

describe("destinazioneSicura (dopo il login)", () => {
  it("accetta percorsi interni", () => {
    expect(destinazioneSicura("/titolare")).toBe("/titolare");
    expect(destinazioneSicura("/cerca?targa=AB123CD")).toBe("/cerca?targa=AB123CD");
  });

  it("rifiuta indirizzi esterni o costruiti ad arte", () => {
    for (const v of [
      "https://sito-truffa.it",
      "//sito-truffa.it",
      "/\\sito-truffa.it",
      "javascript:alert(1)",
      "titolare",
      "/\u0000x",
      `/${"a".repeat(300)}`,
      null,
      undefined,
      42,
    ]) {
      expect(destinazioneSicura(v), String(v)).toBe("/");
    }
  });

  it("non rimanda alla pagina di accesso", () => {
    expect(destinazioneSicura("/login")).toBe("/");
    expect(destinazioneSicura("/login?da=/titolare")).toBe("/");
  });
});

describe("uscita per inattività", () => {
  const ora = 1_800_000_000_000;
  const min = 60_000;

  it("entro il limite la sessione resta aperta", () => {
    expect(inattivitaScaduta(String(ora), ora)).toBe(false);
    expect(inattivitaScaduta(String(ora - (MINUTI_INATTIVITA - 1) * min), ora)).toBe(false);
  });

  it("oltre il limite si esce", () => {
    expect(inattivitaScaduta(String(ora - MINUTI_INATTIVITA * min), ora)).toBe(true);
    expect(inattivitaScaduta(String(ora - 10 * 60 * min), ora)).toBe(true);
  });

  it("senza cookie, o con un cookie manomesso, si esce", () => {
    for (const v of [undefined, "", "abc", "-5", "1e12", `${ora}x`, "9".repeat(20)]) {
      expect(inattivitaScaduta(v, ora), String(v)).toBe(true);
    }
  });

  it("un orario nel futuro (cookie falsificato) non allunga la sessione", () => {
    expect(inattivitaScaduta(String(ora + 10 * min), ora)).toBe(true);
    expect(inattivitaScaduta(String(ora + 30_000), ora)).toBe(false); // piccola differenza di orologio
  });

  it("il messaggio di uscita accetta solo motivi noti", () => {
    expect(motivoUscita("inattivita")).toBe("inattivita");
    expect(motivoUscita("<script>")).toBe("non-abilitato");
    expect(motivoUscita(null)).toBe("non-abilitato");
  });

  it("dopo il login non si viene mandati alla pagina di verifica come destinazione", () => {
    expect(destinazioneSicura("/sessione")).toBe("/");
    expect(destinazioneSicura("/verifica")).toBe("/");
    expect(destinazioneSicura("/verifica?da=/titolare")).toBe("/");
  });
});
