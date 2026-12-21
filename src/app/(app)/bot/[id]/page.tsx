import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { setConversationStatusAction } from "@/lib/bot/actions";
import { getConversation } from "@/lib/bot/queries";
import { AutoRefresh, ManualReply } from "@/components/bot/manual-reply";
import { uuidSchema } from "@/lib/crm/validation";
import { formatSlot } from "@/lib/agenda/slots";
import { discoveryLines, mergeDiscovery } from "@/lib/bot/rules";
import { CONV_STATUS } from "@/lib/bot/labels";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Conversa" };

const STATUS = CONV_STATUS;
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const btn = "inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-brand-50";

export default function ConversaPage({ params }: PageProps<"/bot/[id]">) {
  return (
    <>
      <PageHeader title="Conversa no WhatsApp" description="Histórico completo. Você pode responder o cliente por aqui: a mensagem sai pelo número do bot, sem custo de IA." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content params={params} /></Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/bot/[id]">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const data = await getConversation(id);
  if (!data) notFound();
  const { conv, messages, pauseHours } = data;
  const pausedUntil = conv.status === "human" && conv.bot_paused_until && new Date(conv.bot_paused_until) > new Date() ? new Date(conv.bot_paused_until) : null;
  const st = STATUS[conv.status] ?? STATUS.bot;
  const action = (status: string, label: string) => (
    <form action={setConversationStatusAction}>
      <input type="hidden" name="id" value={conv.id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={btn}>{label}</button>
    </form>
  );

  return (
    <div className="max-w-3xl space-y-4">
      <Card>
        <CardHeader
          title={conv.company?.name ?? `+${conv.phone}`}
          description={`+${conv.phone}${conv.company?.segment ? ` · ${conv.company.segment}` : ""}${conv.company?.lead_score != null ? ` · nota ${conv.company.lead_score}` : ""}`}
          action={<Badge tone={st.tone}>{st.label}</Badge>}
        />
        <CardBody className="space-y-3">
          {conv.summary && <p className="text-sm text-ink"><span className="font-medium">Resumo do bot:</span> {conv.summary}</p>}
          {conv.handoff_reason && <p className="text-sm text-amber-700">{conv.handoff_reason}</p>}
          {discoveryLines(mergeDiscovery(conv.discovery)).length > 0 && (
            <div className="text-sm text-ink">
              <p className="font-medium">O que o cliente já contou do negócio:</p>
              <ul className="mt-1 space-y-0.5 text-muted">
                {discoveryLines(mergeDiscovery(conv.discovery)).map((l) => <li key={l}>{l.slice(2)}</li>)}
              </ul>
            </div>
          )}
          {conv.resume_at && (
            <p className="text-sm text-brand-700">
              <span className="font-medium">Retomada combinada:</span> o bot volta a chamar em {formatSlot(new Date(conv.resume_at))}
              {conv.resume_note ? ` (${conv.resume_note})` : ""}.{conv.status !== "bot" ? " Só vale com a conversa devolvida ao bot." : ""}
            </p>
          )}
          {pausedUntil && (
            <p className="text-sm text-amber-700">
              <span className="font-medium">Bot pausado:</span> vocês responderam; ele volta sozinho em {formatSlot(pausedUntil)} se vocês não mandarem mais nada (cada mensagem de vocês recomeça os {pauseHours} h).
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {conv.status === "bot" && action("human", "Assumir (pausar o bot)")}
            {pausedUntil && action("human", "Manter com vocês (sem prazo)")}
            {(conv.status === "human" || conv.status === "closed") && action("bot", "Devolver ao bot")}
            {conv.status !== "closed" && conv.status !== "opted_out" && action("closed", "Encerrar")}
            {conv.company && <Link href={`/empresas/${conv.company.id}`} className={btn}>Ver empresa</Link>}
          </div>
        </CardBody>
      </Card>
      <ul className="space-y-2">
        {messages.map((m) => (
          <li key={m.id} className={`flex ${m.direction === "outbound" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.direction === "outbound" ? "bg-brand-600 text-white" : "border border-line bg-white text-ink"}`}>
              <p className="whitespace-pre-wrap">{m.kind === "text" ? m.content : `[${m.kind === "audio" ? "áudio" : m.kind === "image" ? "imagem" : "mensagem"}]${m.content ? ` ${m.content}` : ""}`}</p>
              <p className={`mt-1 text-[10px] ${m.direction === "outbound" ? "text-brand-100" : "text-muted"}`}>{m.sent_by === "bot" ? "Bot" : m.sent_by === "human" ? "Equipe" : "Cliente"} · {dt.format(new Date(m.created_at))}</p>
            </div>
          </li>
        ))}
        {messages.length === 0 && <li className="text-sm text-muted">Sem mensagens.</li>}
      </ul>
      {conv.status !== "opted_out"
        ? <ManualReply conversationId={conv.id} botActive={conv.status === "bot"} pauseHours={pauseHours} />
        : <p className="text-sm text-muted">Este contato pediu para não receber mensagens.</p>}
      <AutoRefresh />
    </div>
  );
}
