import { SITE_WEAK_BELOW } from "@/lib/auditor/site-quality";
import { z } from "zod";
import { isMobileBR } from "@/lib/auditor/parse";
import { serviceCode } from "@/lib/auditor/audit";

// SDR — regras puras (testadas em tests/unit/sdr.test.ts).

export type Channel = "whatsapp" | "email" | "phone";
export const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: "WhatsApp", email: "E-mail", phone: "Ligação" };
export const OUTREACH_STATUS = { draft: "Rascunho", approved: "Aprovada", rejected: "Descartada", sent: "Enviada" } as const;
export type OutreachStatus = keyof typeof OUTREACH_STATUS;
export const OUTREACH_TONE: Record<OutreachStatus, "neutral" | "success" | "danger" | "brand"> = { draft: "neutral", approved: "brand", rejected: "danger", sent: "success" };

/** Canal pelo que a empresa tem: celular → WhatsApp; e-mail → e-mail; senão roteiro de ligação. */
export function pickChannel(c: { phone_normalized: string | null; email: string | null }): Channel {
  if (isMobileBR(c.phone_normalized)) return "whatsapp";
  if (c.email) return "email";
  return "phone";
}

// Campos internos tolerantes: texto longo é cortado em vez de invalidar a resposta inteira (a chamada já foi paga).
// A mensagem ao cliente continua estrita: não se corta texto que vai para o cliente.
const txt = (max: number) => z.string().min(1).transform((s) => s.slice(0, max));
export const sdrOutputSchema = z.object({
  diagnosis: txt(700),
  service: z.string().transform((s) => s.slice(0, 10)),
  subject: z.string().transform((s) => s.slice(0, 120)),
  message: z.string().min(1).max(1500),
  qualification_questions: z.array(txt(220)).min(1).transform((a) => a.slice(0, 5)),
  next_action: txt(300),
});
export type SdrOutput = z.infer<typeof sdrOutputSchema>;

const CHANNEL_RULES: Record<Channel, string> = {
  whatsapp: "Canal: WhatsApp. Mensagem CURTA: no máximo 280 caracteres, 2 ou 3 frases (saudação + apresentação em meia frase, 1 detalhe específico da empresa ligado ao serviço, 1 pergunta aberta sobre a rotina ou a dor deles). Tom humano e cordial, sem formatação, no máximo 1 emoji. subject = \"\".",
  email: "Canal: e-mail. Assunto curto e específico (sem caixa alta, sem clickbait). Corpo com no máximo 80 palavras, 2 parágrafos curtos, assinatura com o nome do remetente.",
  phone: "Canal: ligação. message = roteiro de abertura falado com no máximo 50 palavras: apresentação, motivo ligado a um fato observado, pedido de 2 minutos. subject = \"\".",
};

/** Regra do site (D-093): nota abaixo de SITE_WEAK_BELOW → elogio + 2–3 pontos + convite para ver a demo. */
export function siteBlock(audit: Pick<SdrAudit, "site_score" | "site_issues">): string[] {
  if (audit.site_score == null) return [];
  if (audit.site_score >= SITE_WEAK_BELOW) {
    return [`Site da empresa: nota ${audit.site_score}/100 (em bom nível). NÃO critique o site; foque no serviço recomendado.`];
  }
  return [
    `Site da empresa: nota ${audit.site_score}/100 — DEIXANDO A DESEJAR. Pontos a melhorar (fatos verificados):`,
    ...(audit.site_issues ?? []).slice(0, 5).map((i) => `- ${i}`),
    "Mensagem sobre o site, nesta ordem: (1) 1 elogio sincero e específico à empresa, tirado dos fatos observados (serviços, tempo de mercado, avaliações, segmento; nunca inventado); (2) diga com delicadeza que o site está deixando a desejar e cite 2 ou 3 pontos desta lista, em linguagem simples, com a consequência; (3) termine com um pedido de interesse oferecendo mostrar, numa reunião rápida, uma demo de como o site deles ficaria com a Vexa (ex.: \"Posso te mostrar numa conversa rápida uma demo de como ficaria o site de vocês?\"). Recomende o serviço de Site. Tom de quem quer ajudar, nunca de crítica dura.",
  ];
}

export const SDR_SYSTEM = `Você é o SDR da Vexa Flows (automação, IA e sistemas). Escreve a PRIMEIRA abordagem comercial para uma empresa, a partir da auditoria fornecida.
Regras obrigatórias:
- Use somente fatos observados da auditoria. Hipóteses só como pergunta ("vocês já...?"), nunca como afirmação.
- Recomende UM serviço principal do catálogo (código S1, S2...) coerente com a auditoria; "none" se não houver aderência.
- Não cite preços, valores, descontos, prazos, percentuais de resultado nem garantias. Não prometa integrações.
- Não inclua links na primeira mensagem. Não invente nomes de pessoas da empresa.
- Escreva em português do Brasil, natural, sem jargão técnico, sem bajulação e sem parecer spam.
- O remetente é uma pessoa da Vexa Flows (nome fornecido). Personalize com algo específico da empresa.
- A mensagem é sobre o serviço recomendado para ESTA empresa (não é sempre atendimento/IA). DAR ANTES DE PEDIR — estrutura, nesta ordem, em até 4 frases curtas:
  (1) saudação + quem é em poucas palavras (ex.: "Faço parte da equipe da Vexa Flows."), SEM descrever o que a Vexa faz nem listar serviços;
  (2) o ACHADO: 1 fato observado específico da empresa ligado ao serviço recomendado (ex.: o site não abriu, não tem botão de WhatsApp, só aparece no Instagram);
  (3) a consequência para o negócio em 1 frase, sem exagero (ex.: "quem pesquisa vocês no Google encontra uma página fora do ar");
  (4) termine com UM pedido de interesse fácil de aceitar, que ofereça algo (ex.: "Quer que eu te mande o que encontrei?", "Faz sentido eu te mostrar como ficaria?").
- Na primeira mensagem NÃO faça pergunta de descoberta e NUNCA pergunta de "isso ou aquilo" (ex.: "mais pelo Google ou por indicação?"): leva a um beco sem saída. Exemplos de achado por serviço: site → site fora do ar, lento ou sem versão para celular; agendamento → marca só por telefone; agente de IA/atendimento → sem resposta fora do horário; CRM → orçamento sem retorno; tráfego → não aparece nos anúncios da região.
- NUNCA ofereça saída ou dispensa ao cliente: nada de "se não fizer sentido, é só me avisar", "pode ignorar", "se não tiver interesse, tudo bem" ou parecidos.
- diagnosis: 2–3 frases para uso interno (por que abordar e qual dor provável, separando o que é fato do que é hipótese).
- qualification_questions: 3–5 perguntas para descobrir necessidade, volume, processo atual e decisor.
- next_action: o próximo passo interno recomendado (ex.: "se responder, propor reunião de 20 min").`;

export type SdrAudit = {
  summary: string | null;
  observed_facts: { fact: string; source: string }[];
  hypotheses: { hypothesis: string; based_on: string }[];
  opportunities: { service_id: string; service_name: string; reason: string }[];
  recommended_service_id: string | null;
  site_score?: number | null;
  site_issues?: string[] | null;
};
export type SdrService = { id: string; name: string; description: string | null; problems_solved: string | null; deliverables: string | null };

const clip = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function buildSdrPrompt(opts: {
  company: { name: string; segment: string | null; city: string | null };
  audit: SdrAudit; services: SdrService[]; channel: Channel; sender: string; botMode?: boolean;
}) {
  const { company, audit, services, channel, sender, botMode } = opts;
  const lines = [
    botMode
      ? `Remetente: a equipe da Vexa Flows. Na primeira frase, apresente-se como parte da equipe da Vexa Flows (ex.: "Oi, tudo bem? Faço parte da equipe da Vexa Flows."). Não diga que é IA nem assistente virtual, não invente nome de pessoa e não afirme ser humano; fale em "nossa equipe".`
      : `Remetente: ${sender}, da Vexa Flows.`,
    CHANNEL_RULES[channel],
    "",
    `## Empresa: ${company.name}${company.segment ? ` · ${company.segment}` : ""}${company.city ? ` · ${company.city}` : ""}`,
    "",
    "## Auditoria",
    `Resumo: ${clip(audit.summary, 700)}`,
    "Fatos observados:",
    ...audit.observed_facts.map((f) => `- ${clip(f.fact, 250)}`),
    "Hipóteses (não confirmadas):",
    ...(audit.hypotheses.length ? audit.hypotheses.map((h) => `- ${clip(h.hypothesis, 250)}`) : ["- nenhuma"]),
    ...siteBlock(audit),
    "Oportunidades apontadas:",
    ...(audit.opportunities.length ? audit.opportunities.map((o) => `- ${o.service_name}: ${clip(o.reason, 250)}`) : ["- nenhuma"]),
    "",
    "## Catálogo",
    ...services.map((s, i) => {
      const rec = s.id === audit.recommended_service_id ? " [recomendado pela auditoria]" : "";
      return `${serviceCode(i)} — ${s.name}${rec}: ${clip(s.description, 200)}${s.problems_solved ? ` | Resolve: ${clip(s.problems_solved, 200)}` : ""}${s.deliverables ? ` | Entrega: ${clip(s.deliverables, 160)}` : ""}`;
    }),
  ];
  return lines.join("\n");
}

/** Aviso de canal: WhatsApp escolhido para telefone que não é celular. */
export function channelWarning(channel: Channel, phoneNormalized: string | null): string | null {
  if (channel !== "whatsapp") return null;
  if (!phoneNormalized) return "Empresa sem telefone: não há número para o WhatsApp.";
  return isMobileBR(phoneNormalized) ? null : "Telefone fixo: provavelmente não tem WhatsApp. Confira antes de enviar ou use ligação/e-mail.";
}

/** Avisos para o revisor humano (não bloqueiam): link, preço/garantia, tamanho, placeholder. */
export function checkMessage(text: string, channel: Channel): string[] {
  const w: string[] = [];
  if (/https?:\/\/|www\.|\.com(\.br)?\b/i.test(text)) w.push("Contém link — evite na primeira mensagem.");
  if (/R\$\s?\d|\breais\b|\d+\s?%|desconto|gr[aá]tis|garant/i.test(text)) w.push("Menciona preço, percentual, desconto ou garantia — revise.");
  if (channel === "whatsapp" && text.length > 400) w.push("Longa para WhatsApp (mais de 400 caracteres).");
  if (/\[[^\]]+\]|\{[^}]+\}|<nome>|XXX/i.test(text)) w.push("Tem marcador para preencher (ex.: [nome]).");
  return w;
}

export function serviceIdFromCode(code: string, services: { id: string }[]): string | null {
  const m = /^S(\d+)$/.exec(code.trim());
  const i = m ? Number(m[1]) - 1 : -1;
  return services[i]?.id ?? null;
}

/** Link do WhatsApp com o texto pronto (o envio é feito pela pessoa, no app dela). */
export function whatsappLink(phoneNormalized: string, text: string): string {
  return `https://wa.me/${phoneNormalized.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function mailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const editOutreachSchema = z.object({
  subject: z.string().trim().max(150, "Máximo de 150 caracteres."),
  content: z.string().trim().min(1, "A mensagem não pode ficar vazia.").max(3000, "Máximo de 3000 caracteres."),
});
