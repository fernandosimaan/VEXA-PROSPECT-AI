import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

export function AccessDenied() {
  return (
    <EmptyState
      icon={ShieldAlert}
      title="Acesso restrito"
      description="Esta área é exclusiva para administradores. Fale com um administrador se precisar de acesso."
    />
  );
}
