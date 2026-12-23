import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { AssistantChat } from "@/components/assistant/chat";
import { ASSISTANT_SUGGESTIONS } from "@/lib/assistant/rules";

export const metadata: Metadata = { title: "Assistente" };

export default function AssistantPage() {
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Assistente do CRM" description="Tire dúvidas e pergunte sobre os dados. Ele só consulta (não altera nada) e usa o Gemini no plano gratuito." />
      <AssistantChat suggestions={ASSISTANT_SUGGESTIONS} />
      <p className="text-xs text-muted">
        A conversa fica só nesta tela (some ao sair). No plano gratuito, o Google pode usar o que é enviado ao Gemini para melhorar os produtos dele;
        o assistente não manda telefones nem e-mails, mas manda nomes de empresas e resumos.
      </p>
    </div>
  );
}
