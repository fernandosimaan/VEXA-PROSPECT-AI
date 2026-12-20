"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Moon, Sun, UserRound } from "lucide-react";
import { signOutAction } from "@/lib/auth/actions";
import { Badge } from "@/components/ui/badge";

const ROLE_LABEL = { admin: "Administrador", sales: "Comercial" } as const;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Alterna tema escuro (padrão) / claro e lembra a escolha neste navegador. */
function ThemeToggle() {
  // só aparece com o menu aberto (depois da hidratação), então pode ler o documento direto
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "light" ? "light" : "dark");
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("vpa-theme", next); } catch { /* navegador sem armazenamento: vale só nesta aba */ }
    setTheme(next);
  };
  return (
    <button type="button" role="menuitem" onClick={toggle} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-brand-50">
      {theme === "dark" ? <Sun className="size-4 text-muted" aria-hidden /> : <Moon className="size-4 text-muted" aria-hidden />}
      {theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
    </button>
  );
}

export function UserMenuButton({ name, email, role }: { name: string; email: string; role: "admin" | "sales" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-brand-50"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
          {initials(name)}
        </span>
        <span className="hidden max-w-40 truncate text-sm font-medium text-ink sm:block">{name}</span>
        <ChevronDown className="size-4 text-muted" aria-hidden />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-white p-1.5 shadow-lg">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-xs text-muted">{email}</p>
            <Badge tone={role === "admin" ? "brand" : "neutral"} className="mt-2">
              {ROLE_LABEL[role]}
            </Badge>
          </div>
          <div className="my-1 border-t border-line" />
          <Link
            href="/perfil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-brand-50"
          >
            <UserRound className="size-4 text-muted" aria-hidden /> Meu perfil
          </Link>
          <ThemeToggle />
          <form action={signOutAction}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut className="size-4" aria-hidden /> Sair
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
