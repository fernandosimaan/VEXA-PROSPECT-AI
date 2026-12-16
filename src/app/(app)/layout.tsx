import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { UserMenu } from "@/components/layout/user-menu";
import { Skeleton } from "@/components/ui/skeleton";

// Rotas protegidas: o proxy exige sessão; cada página/ação valida de novo via getCurrentUser().
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      userSlot={
        <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
          <UserMenu />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
