import Link from "next/link";

export default function NonTrovata() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Pagina non trovata</h1>
      <Link href="/" className="text-sm underline">
        Torna alla home
      </Link>
    </main>
  );
}
