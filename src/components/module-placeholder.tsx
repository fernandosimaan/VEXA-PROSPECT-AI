import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { allNavItems } from "@/lib/navigation";

/** Página de módulo ainda não implementado. Não exibe dados fictícios. */
export function ModulePlaceholder({ href, description }: { href: string; description: string }) {
  const item = allNavItems.find((i) => i.href === href);
  if (!item) throw new Error(`Rota não registrada na navegação: ${href}`);

  return (
    <>
      <PageHeader title={item.label} description={description} />
      <EmptyState
        icon={item.icon}
        title="Módulo em construção"
        description={
          <>
            Este módulo será entregue na <strong className="text-ink">{item.stage}</strong> do plano de
            desenvolvimento.
          </>
        }
        action={item.stage && <Badge tone="brand">{item.stage}</Badge>}
      />
    </>
  );
}
