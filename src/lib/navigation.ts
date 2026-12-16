import {
  Building2,
  ClipboardList,
  FileText,
  KanbanSquare,
  LayoutDashboard,
  Radar,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Etapa do plano em que o módulo é entregue (exibido enquanto não estiver pronto). */
  stage?: string;
  ready: boolean;
};

export type NavGroup = { title: string; items: NavItem[] };

// Ordem e etapas conforme docs/DEVELOPMENT_PLAN.md
export const navigation: NavGroup[] = [
  {
    title: "Visão geral",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard, ready: true }],
  },
  {
    title: "CRM",
    items: [
      { href: "/empresas", label: "Empresas", icon: Building2, stage: "Etapa 4", ready: false },
      { href: "/contatos", label: "Contatos", icon: Users, stage: "Etapa 4", ready: false },
      { href: "/pipeline", label: "Pipeline", icon: KanbanSquare, stage: "Etapa 5", ready: false },
      { href: "/tarefas", label: "Tarefas", icon: ClipboardList, stage: "Etapa 5", ready: false },
      { href: "/propostas", label: "Propostas", icon: FileText, stage: "Etapa 5", ready: false },
    ],
  },
  {
    title: "Prospecção",
    items: [{ href: "/campanhas", label: "Campanhas", icon: Radar, stage: "Etapa 7", ready: false }],
  },
  {
    title: "Sistema",
    items: [{ href: "/configuracoes", label: "Configurações", icon: Settings, ready: true }],
  },
];

/** Títulos de páginas fora do menu lateral (exibidos no cabeçalho). */
export const extraTitles: Record<string, string> = {
  "/perfil": "Meu perfil",
};

export const allNavItems = navigation.flatMap((g) => g.items);

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === "/") return allNavItems.find((i) => i.href === "/");
  return allNavItems
    .filter((i) => i.href !== "/")
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}
