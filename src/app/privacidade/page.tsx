import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de Privacidade — Vexa Flows" };

// Página pública e estática (exigida pelo Google para publicar o acesso de backup ao Drive).
export default function PrivacidadePage() {
  return (
    <main className="min-h-dvh bg-surface px-6 py-12">
      <article className="mx-auto max-w-2xl space-y-4 text-sm leading-relaxed text-ink">
        <h1 className="text-2xl font-bold">Política de Privacidade</h1>
        <p className="text-xs text-ink/60">Vexa Flows · Brasília-DF · atualizada em 19/12/2026</p>
        <p>
          O Vexa Prospect AI é o sistema interno de prospecção e CRM da Vexa Flows, usado apenas pela equipe da empresa.
          Ele não é oferecido ao público.
        </p>
        <h2 className="pt-2 text-base font-semibold">Dados tratados</h2>
        <p>
          Dados públicos de empresas (nome, endereço, telefone, site), obtidos em fontes abertas como o Google Maps, e as
          conversas comerciais mantidas com essas empresas. Quem pedir para não ser contatado é marcado e não recebe novas
          mensagens.
        </p>
        <h2 className="pt-2 text-base font-semibold">Google Drive</h2>
        <p>
          O aplicativo &quot;Vexa Backup&quot; usa apenas a permissão de acesso aos arquivos criados por ele mesmo
          (<code>drive.file</code>), para guardar cópias de segurança do banco de dados no Google Drive da própria Vexa
          Flows. Ele não lê, não altera e não compartilha nenhum outro arquivo do Drive, e esses dados não são repassados a
          terceiros.
        </p>
        <h2 className="pt-2 text-base font-semibold">Seus direitos (LGPD)</h2>
        <p>
          Você pode pedir acesso, correção ou exclusão dos seus dados, ou que não entremos mais em contato, pelo e-mail{" "}
          <a className="font-medium text-brand-600" href="mailto:vexaflows@gmail.com">vexaflows@gmail.com</a>.
        </p>
      </article>
    </main>
  );
}
