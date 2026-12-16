import { COMPANY_STATUS_LABEL } from "@/lib/crm/validation";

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

type Change = { old?: unknown; new?: unknown };
type Entry = { entity_type: string; action: string; changes: unknown };

const statusLabel = (v: unknown) => COMPANY_STATUS_LABEL[v as keyof typeof COMPANY_STATUS_LABEL] ?? String(v ?? "—");

export function describeActivity(e: Entry): { title: string; detail?: string } {
  const entity = ENTITY[e.entity_type] ?? e.entity_type;
  const ch = (e.changes ?? {}) as Record<string, Change & Record<string, unknown>>;
  const nameOf = () => (typeof (ch as Record<string, unknown>).name === "string" ? String((ch as Record<string, unknown>).name) : undefined);

  switch (e.action) {
    case "insert":
      return { title: e.entity_type === "companies" ? "Empresa cadastrada" : `${entity} adicionado(a)`, detail: nameOf() };
    case "archive":
      return { title: `${entity} arquivado(a)` };
    case "unarchive":
      return { title: `${entity} restaurado(a)` };
    case "delete":
      return { title: `${entity} excluído(a)` };
    case "status_change": {
      const s = ch.status;
      const detail = e.entity_type === "companies" ? `${statusLabel(s?.old)} → ${statusLabel(s?.new)}` : `${String(s?.old ?? "—")} → ${String(s?.new ?? "—")}`;
      return { title: `Status ${e.entity_type === "companies" ? "da empresa" : `de ${entity.toLowerCase()}`} alterado`, detail };
    }
    case "stage_change":
      return { title: "Etapa do pipeline alterada", detail: `${String(ch.stage?.old ?? "—")} → ${String(ch.stage?.new ?? "—")}` };
    default: {
      const fields = Object.keys(ch).map((k) => FIELD[k] ?? k).filter(Boolean);
      return { title: `${entity} atualizado(a)`, detail: fields.length ? `Campos: ${[...new Set(fields)].join(", ")}` : undefined };
    }
  }
}
