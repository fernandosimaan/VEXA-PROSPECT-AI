import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { listCompanyOutreach } from "@/lib/sdr/queries";
import { pickChannel } from "@/lib/sdr/sdr";
import { GenerateOutreachForm } from "@/components/sdr/generate-form";
import { OutreachItem } from "@/components/sdr/outreach-item";

type C = { id: string; phone_normalized: string | null; email: string | null; do_not_contact: boolean; archived_at: string | null };

export async function OutreachSection({ company }: { company: C }) {
  const supabase = await createClient();
  const [messages, { count: audits }] = await Promise.all([
    listCompanyOutreach(company.id),
    supabase.from("audits").select("id", { count: "exact", head: true }).eq("company_id", company.id),
  ]);
  const blocked = company.do_not_contact ? "Empresa marcada como “não contatar”." : company.archived_at ? "Empresa arquivada." : !audits ? "Faça a “Análise com IA” primeiro: o SDR escreve a partir dela." : undefined;
  return (
    <Card>
      <CardHeader title={`Abordagem (SDR) · ${messages.length}`} description="A IA escreve um rascunho; nada é enviado sem a sua aprovação." />
      <CardBody className="space-y-4">
        <GenerateOutreachForm companyId={company.id} suggested={pickChannel(company)} disabled={Boolean(blocked)}
          hint={blocked ?? "Custo típico: menos de 1 centavo de real por rascunho."} />
        {messages.map((m) => <OutreachItem key={m.id} m={m} phone={company.phone_normalized} email={company.email} />)}
      </CardBody>
    </Card>
  );
}
