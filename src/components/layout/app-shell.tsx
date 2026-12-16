"use client";

import { Suspense, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { extraTitles, findNavItem } from "@/lib/navigation";
import { Sidebar } from "./sidebar";
import { Logo } from "./logo";

export function AppShell({ children, userSlot }: { children: ReactNode; userSlot?: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  return (
    <div className="min-h-dvh">
      {/* Sidebar fixa (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      {/* Sidebar em gaveta (mobile/tablet) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-brand-950/60" aria-label="Fechar menu" onClick={close} />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-xl">
            <Sidebar onNavigate={close} />
            <button
              onClick={close}
              className="absolute right-3 top-4 rounded-md p-1.5 text-brand-200 hover:bg-white/10"
              aria-label="Fechar menu"
            >
              <X className="size-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            className="-ml-1 rounded-md p-2 text-muted hover:bg-brand-50 hover:text-ink lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="lg:hidden">
            <Logo compact />
          </div>
          <div className="min-w-0 flex-1">
            <Suspense fallback={null}>
              <CurrentTitle />
            </Suspense>
          </div>
          {userSlot}
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

function CurrentTitle() {
  const pathname = usePathname();
  const title = findNavItem(pathname)?.label ?? extraTitles[pathname] ?? "Vexa Prospect AI";
  return <p className="truncate text-sm font-semibold text-ink">{title}</p>;
}
