import { AppShell } from "@/components/layout/app-shell";

// Proteção de rotas (login) entra na Etapa 3 — autenticação.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
