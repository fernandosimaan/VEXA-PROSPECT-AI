import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-surface px-6 text-center">
      <p className="text-sm font-semibold text-brand-600">404</p>
      <h1 className="text-2xl font-bold text-ink">Página não encontrada</h1>
      <Link href="/" className="text-sm font-medium text-brand-600 hover:text-brand-700">
        Voltar ao início
      </Link>
    </main>
  );
}
