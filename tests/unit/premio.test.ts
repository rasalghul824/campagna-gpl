import { describe, expect, it } from "vitest";
import { motivoValido, valutaPremio } from "@/lib/dominio/premio";

describe("valutaPremio", () => {
  it("con 500 litri o più il premio è pronto, senza conferme", () => {
    expect(valutaPremio(500)).toMatchObject({ stato: "pronto" });
    expect(valutaPremio(612.5)).toMatchObject({ stato: "pronto", messaggio: expect.stringContaining("612,5 L") });
  });

  it("sotto i 500 litri serve una conferma esplicita", () => {
    const v = valutaPremio(420);
    expect(v).toMatchObject({ stato: "sotto-soglia", messaggio: expect.stringContaining("ne mancano 80") });
    expect(v.stato === "sotto-soglia" && v.conferma).toMatch(/comunque/);
  });

  it("con 0 litri niente pulsante (premio già registrato)", () => {
    expect(valutaPremio(0)).toMatchObject({ stato: "nessun-litro" });
  });
});

describe("motivoValido", () => {
  it("richiede 3–200 caratteri e pulisce gli spazi", () => {
    expect(motivoValido("  letto   80 invece di 30 ")).toBe("letto 80 invece di 30");
    expect(motivoValido("ok")).toBeNull();
    expect(motivoValido("   ")).toBeNull();
    expect(motivoValido("x".repeat(201))).toBeNull();
    expect(motivoValido(null)).toBeNull();
  });
});
