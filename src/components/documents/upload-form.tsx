"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { confirmUploadAction, prepareUploadAction } from "@/lib/documents/actions";
import { ACCEPT, BUCKET, CATEGORIES, checkFile } from "@/lib/documents/rules";
import { FormAlert } from "@/components/ui/form";

/** Envio de arquivos: o navegador manda direto ao armazenamento com um link assinado de uso único emitido pelo servidor. */
export function UploadForm({ companies, defaultCompanyId }: { companies: { id: string; name: string }[]; defaultCompanyId?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState("contrato");
  const [companyId, setCompanyId] = useState(defaultCompanyId ?? "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function send() {
    const files = Array.from(input.current?.files ?? []);
    if (!files.length) { setMsg({ tone: "error", text: "Escolha ao menos um arquivo." }); return; }
    setBusy(true); setMsg(null);
    const supabase = createClient();
    let ok = 0;
    const errors: string[] = [];
    for (const file of files) {
      const check = checkFile(file);
      if (!check.ok) { errors.push(`${file.name}: ${check.error}`); continue; }
      const prep = await prepareUploadAction({ name: file.name, size: file.size, category, companyId: companyId || null, notes: notes || null });
      if (!prep.ok) { errors.push(`${file.name}: ${prep.error}`); continue; }
      const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(prep.path, prep.token, file, { contentType: check.mime });
      if (error) { errors.push(`${file.name}: falha no envio`); continue; }
      const conf = await confirmUploadAction(prep.id);
      if (conf.ok) ok++; else errors.push(`${file.name}: ${conf.error}`);
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    setNotes("");
    setMsg(errors.length ? { tone: "error", text: `${ok} enviado(s). ${errors.join(" · ")}` } : { tone: "success", text: `${ok} arquivo(s) enviado(s).` });
    router.refresh();
  }

  const field = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
  return (
    <div className="space-y-3">
      {msg && <FormAlert tone={msg.tone}>{msg.text}</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium text-ink sm:col-span-2">Arquivos (até 20 MB cada)
          <input ref={input} type="file" multiple accept={ACCEPT} className={`${field} py-2 file:mr-3 file:rounded-md file:border-0 file:bg-brand-600 file:px-3 file:py-1 file:text-sm file:text-white`} />
        </label>
        <label className="space-y-1.5 text-sm font-medium text-ink">Tipo
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
            {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium text-ink">Empresa (opcional)
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={field}>
            <option value="">Sem empresa</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium text-ink sm:col-span-2">Observação (opcional)
          <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Ex.: contrato assinado, versão final" className={field} />
        </label>
      </div>
      <button type="button" onClick={send} disabled={busy}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        <Upload className="size-4" aria-hidden /> {busy ? "Enviando…" : "Enviar"}
      </button>
    </div>
  );
}

/** Botões de baixar e excluir de cada arquivo. */
export function FileActions({ id, canDelete }: { id: string; canDelete: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const download = async () => {
    setBusy(true); setErr(null);
    const { downloadUrlAction } = await import("@/lib/documents/actions");
    const r = await downloadUrlAction(id);
    setBusy(false);
    if (r.ok) window.location.href = r.url; else setErr(r.error);
  };
  const remove = async () => {
    if (!confirm("Excluir este arquivo? Ele será apagado do armazenamento e não poderá ser recuperado.")) return;
    setBusy(true); setErr(null);
    const { deleteDocumentAction } = await import("@/lib/documents/actions");
    const r = await deleteDocumentAction(id);
    setBusy(false);
    if (r.ok) router.refresh(); else setErr(r.error ?? "Falha ao excluir.");
  };
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={download} disabled={busy} className="h-8 rounded-lg border border-line px-3 text-sm text-ink hover:bg-brand-50 disabled:opacity-60">Baixar</button>
      {canDelete && <button type="button" onClick={remove} disabled={busy} className="h-8 rounded-lg px-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60">Excluir</button>}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
