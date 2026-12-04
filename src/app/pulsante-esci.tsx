import { esci } from "@/app/login/azioni";

export function PulsanteEsci() {
  return (
    <form action={esci}>
      <button type="submit" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm">
        Esci
      </button>
    </form>
  );
}
