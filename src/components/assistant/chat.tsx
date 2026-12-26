"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, SendHorizontal, Sparkles, Trash2 } from "lucide-react";
import { askAssistantAction } from "@/lib/assistant/actions";
import { Button } from "@/components/ui/button";
import { cn, enterSubmits } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; text: string; links?: { label: string; href: string }[]; error?: boolean };

export function AssistantChat({ suggestions }: { suggestions: string[] }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  // Corpo em bloco: no Chrome atual scrollIntoView devolve uma Promise, e o React a trataria como "limpeza" do efeito
  // (erro "h is not a function" que derrubava a tela ao receber a resposta — D-104).
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, pending]);

  function ask(q: string) {
    const question = q.trim();
    if (!question || pending) return;
    const history = messages.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text.slice(0, 4000) }));
    setMessages((m) => [...m, { role: "user", text: question }]);
    setText("");
    start(async () => {
      try {
        const r = await askAssistantAction({ question, history });
        setMessages((m) => [...m, r.ok ? { role: "assistant", text: r.answer, links: r.links } : { role: "assistant", text: r.message, error: true }]);
      } catch (e) {
        // Falha de rede ou CRM atualizado com a página aberta: mostra aqui, sem derrubar a tela (D-104).
        console.error("[assistente]", e);
        setMessages((m) => [...m, { role: "assistant", error: true, text: "Não consegui receber a resposta. Se o CRM foi atualizado agora há pouco, recarregue a página (F5) e pergunte de novo." }]);
      }
    });
  }

  return (
    <div className="flex min-h-[60vh] flex-col rounded-xl border border-line bg-white shadow-sm">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm text-muted"><Sparkles className="size-4 text-brand-600" aria-hidden /> Pergunte sobre empresas, pipeline, reuniões, conversas do bot, abordagens, tarefas ou como usar o CRM.</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-line px-3 py-1.5 text-left text-sm text-ink hover:bg-brand-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm",
              m.role === "user" ? "bg-brand-600 text-white" : m.error ? "border border-red-200 bg-red-50 text-red-800" : "border border-line bg-slate-50 text-ink")}>
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              {m.links && m.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.links.map((l) => <Link key={l.href} href={l.href} className="rounded-md border border-line bg-white px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">{l.label}</Link>)}
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Analisando os dados do CRM…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex items-end gap-2 border-t border-line p-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} placeholder="Escreva sua pergunta…"
          aria-label="Pergunta para o assistente"
          onKeyDown={(e) => { if (enterSubmits(e)) { e.preventDefault(); ask(text); } }}
          className="min-h-10 flex-1 resize-y rounded-lg border border-line px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
        {messages.length > 0 && (
          <Button variant="ghost" size="md" onClick={() => setMessages([])} disabled={pending} aria-label="Limpar conversa" title="Limpar conversa"><Trash2 className="size-4" aria-hidden /></Button>
        )}
        <Button type="submit" disabled={pending || text.trim().length < 2} aria-label="Enviar pergunta"><SendHorizontal className="size-4" aria-hidden /></Button>
      </form>
    </div>
  );
}
