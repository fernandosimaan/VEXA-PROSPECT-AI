"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

const RELOAD_KEY = "vexa:reloaded-after-update";
const isStaleBuild = (e: unknown) => /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Failed to find Server Action/i.test(String((e as Error)?.message ?? e));

/** Erro em uma página do CRM (D-104): mensagem em português, o detalhe do erro e opção de recarregar. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    // CRM atualizado com a página aberta: recarrega uma vez sozinho para pegar a versão nova.
    if (isStaleBuild(error)) {
      try {
        if (!sessionStorage.getItem(RELOAD_KEY)) { sessionStorage.setItem(RELOAD_KEY, "1"); window.location.reload(); }
      } catch { /* sem sessionStorage: segue com a tela */ }
    }
  }, [error]);
  const e = error as { message?: string; digest?: string } | null;
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-line bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold text-ink">Algo deu errado nesta página</h1>
      <p className="text-sm text-muted">Tente de novo. Se o CRM acabou de ser atualizado, recarregar a página resolve.</p>
      <p className="break-words rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-muted">
        {e?.digest ? `Erro no servidor (código ${e.digest})` : (e?.message || "Erro desconhecido").slice(0, 300)}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => retry()}>Tentar de novo</Button>
        <Button variant="secondary" onClick={() => window.location.reload()}>Recarregar a página</Button>
      </div>
    </div>
  );
}
