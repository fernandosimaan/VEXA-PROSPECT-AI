"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { findNavItem, navigation } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-brand-950 text-brand-100">
      <div className="flex h-16 items-center border-b border-white/10 px-5">
        <Link href="/" onClick={onNavigate} aria-label="Início">
          <Logo />
        </Link>
      </div>

      <Suspense fallback={<NavList onNavigate={onNavigate} />}>
        <ActiveNavList onNavigate={onNavigate} />
      </Suspense>

      <div className="border-t border-white/10 px-5 py-3 text-[11px] text-brand-300/70">
        Vexa Prospect AI · v0.1
      </div>
    </div>
  );
}

/** Lê a rota atual (precisa ficar dentro de <Suspense> com Cache Components). */
function ActiveNavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavList activeHref={findNavItem(pathname)?.href} onNavigate={onNavigate} />;
}

function NavList({ activeHref, onNavigate }: { activeHref?: string; onNavigate?: () => void }) {
  return (
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
        {navigation.map((group) => (
          <div key={group.title} className="mb-5">
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-300/70">
              {group.title}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeHref === item.href;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-brand-100/80 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      <Icon className={cn("size-4.5 shrink-0", isActive ? "text-accent-400" : "text-brand-300")} aria-hidden />
                      <span className="flex-1">{item.label}</span>
                      {!item.ready && item.stage && (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[10px] font-medium",
                            isActive ? "bg-white/15 text-white" : "bg-white/5 text-brand-300/80",
                          )}
                          title={`Disponível na ${item.stage}`}
                        >
                          {item.stage.replace("Etapa ", "E")}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
  );
}
