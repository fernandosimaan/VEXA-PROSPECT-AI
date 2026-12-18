import { COMPANY_STATUS_LABEL } from "@/lib/crm/validation";
import { PROPOSAL_STATUS, STAGE_LABEL, TASK_STATUS } from "@/lib/crm/pipeline";
import { OUTREACH_STATUS } from "@/lib/sdr/sdr";

// Textos da linha do tempo (activity_log). Puro e testável.

const ENTITY: Record<string, string> = {
  companies: "Empresa", contacts: "Contato", deals: "Oportunidade", tasks: "Tarefa", interactions: "Interação",
  proposals: "Proposta", audits: "Análise de IA", lead_scores: "Pontuação", outreach_messages: "Abordagem",
};

const FIELD: Record<string, string> = {
  name: "nome", website: "site", phone: "telefone", email: "e-mail", instagram_url: "Instagram", address: "endereço",
  city: "cidade", state: "UF", segment: "segmento", status: "status", do_not_contact: "não contatar", notes: "observações",
  position: "cargo", stage: "etapa", website_domain: "", phone_normalized: "", updated_at: "", archived_at: "",
};

// gênero gramatical: "a" = feminino, "o" = masculino
const GENDER: Record<string, "a" | "o"> = {
  companies: "a", contacts: "o", deals: "a", tasks: "a", interactions: "a", proposals: "a",
  audits: "a", lead_scores: "a", outreach_messages: "a",
};

type Change = { old?: unknown; new?: unknown };
type Entry = { entity_type: string; action: string; changes: unknown };

const statusLabel = (v: unknown) => COMPANY_STATUS_LABEL[v as keyof typeof COMPANY_STATUS_LABEL] ?? String(v ?? "—");
const stageLabel = (v: unknown) => STAGE_LABEL[v as keyof typeof STAGE_LABEL] ?? String(v ?? "—");
function otherStatusLabel(entity: string, v: unknown): string {
  const map = (entity === "tasks" ? TASK_STATUS : entity === "proposals" ? PROPOSAL_STATUS : entity === "outreach_messages" ? OUTREACH_STATUS : {}) as Record<string, string>;
  return map[String(v)] ?? String(v ?? "—");
}

export function describeActivity(e: Entry): { title: string; detail?: string } {
  const entity = ENTITY[e.entity_type] ?? e.entity_type;
  const g = GENDER[e.entity_type] ?? "o";
  const ch = (e.changes ?? {}) as Record<string, Change & Record<string, unknown>>;
  const nameOf = () => (typeof (ch as Record<string, unknown>).name === "string" ? String((ch as Record<string, unknown>).name) : undefined);

  switch (e.action) {
    case "insert":
      if (e.entity_type === "audits") return { title: "Análise de IA realizada", detail: (ch as Record<string, unknown>).version ? `Versão ${String((ch as Record<string, unknown>).version)}` : undefined };
      if (e.entity_type === "outreach_messages") return { title: "Abordagem gerada (rascunho)" };
      if (e.entity_type === "lead_scores") return { title: "Nota do lead calculada", detail: (ch as Record<string, unknown>).score != null ? `${String((ch as Record<string, unknown>).score)}/100` : undefined };
      return { title: e.entity_type === "companies" ? "Empresa cadastrada" : `${entity} adicionad${g}`, detail: nameOf() };
    case "archive":
      return { title: `${entity} arquivad${g}` };
    case "unarchive":
      return { title: `${entity} restaurad${g}` };
    case "delete":
      return { title: `${entity} excluíd${g}` };
    case "status_change": {
      const s = ch.status;
      const detail = e.entity_type === "companies" ? `${statusLabel(s?.old)} → ${statusLabel(s?.new)}` : `${otherStatusLabel(e.entity_type, s?.old)} → ${otherStatusLabel(e.entity_type, s?.new)}`;
      return { title: `Status ${e.entity_type === "companies" ? "da empresa" : `de ${entity.toLowerCase()}`} alterado`, detail };
    }
    case "stage_change":
      return { title: "Etapa do pipeline alterada", detail: `${stageLabel(ch.stage?.old)} → ${stageLabel(ch.stage?.new)}` };
    default: {
      const fields = Object.keys(ch).map((k) => FIELD[k] ?? k).filter(Boolean);
      return { title: `${entity} atualizad${g}`, detail: fields.length ? `Campos: ${[...new Set(fields)].join(", ")}` : undefined };
    }
  }
}
