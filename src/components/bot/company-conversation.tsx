import Link from "next/link";
import { listCompanyConversations } from "@/lib/bot/queries";
import { conversationCard } from "@/lib/bot/labels";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const btn = "inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-brand-50";

/** Ficha da empresa: o que o bot conversou e o que o cliente contou do negócio. Some se não houver conversa. */
export async function CompanyConversationCard({ companyId }: { companyId: string }) {
  const rows = await listCompanyConversations(companyId);
  if (!rows.length) return null;
  const [main, ...others] = rows.map((r) => conversationCard(r));
  return (
    <Card>
      <CardHeader
        title="Conversa no WhatsApp"
        description={`${main.phone}${main.lastActivity ? ` · última mensagem ${dt.format(new Date(main.lastActivity))}` : ""}`}
        action={<Link href={main.href} className={btn}>Abrir conversa</Link>}
      />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={main.status.tone}>{main.status.label}</Badge>
          {main.interest && <span className="text-xs text-muted">interesse {main.interest}</span>}
        </div>
        {main.meeting && <p className="text-sm font-medium text-emerald-700">{main.meeting}</p>}
        {main.resume && <p className="text-sm text-brand-700">{main.resume}</p>}
        {main.pause && <p className="text-sm text-amber-700">{main.pause}</p>}
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">O que o cliente contou do negócio</p>
          {main.facts.length
            ? <ul className="mt-1 space-y-0.5 text-sm text-ink">{main.facts.map((f) => <li key={f}>{f}</li>)}</ul>
            : <p className="mt-1 text-sm text-muted">Ainda nada: o bot anota conforme a conversa avança.</p>}
        </div>
        {main.summary && <p className="text-sm text-ink"><span className="font-medium">Resumo do bot:</span> {main.summary}</p>}
        {others.length > 0 && (
          <p className="text-xs text-muted">
            Outras conversas: {others.map((o, i) => <span key={o.href}>{i > 0 && ", "}<Link href={o.href} className="text-brand-600 hover:underline">{o.phone}</Link></span>)}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
