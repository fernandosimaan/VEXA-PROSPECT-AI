import {
  Bot,
  BarChart3,
  BellRing,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  FolderOpen,
  KanbanSquare,
  LayoutDashboard,
  MessageSquareText,
  Radar,
  Settings,
  Sparkles,
  Users,
  Workflow,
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
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard, ready: true },
      { href: "/relatorios", label: "Relatórios", icon: BarChart3, ready: true },
      { href: "/assistente", label: "Assistente", icon: Sparkles, ready: true },
    ],
  },
  {
    title: "CRM",
    items: [
      { href: "/acompanhamento", label: "Follow-up", icon: BellRing, ready: true },
      { href: "/empresas", label: "Empresas", icon: Building2, ready: true },
      { href: "/contatos", label: "Contatos", icon: Users, ready: true },
      { href: "/pipeline", label: "Pipeline", icon: KanbanSquare, ready: true },
      { href: "/agenda", label: "Agenda", icon: CalendarDays, ready: true },
      { href: "/tarefas", label: "Tarefas", icon: ClipboardList, ready: true },
      { href: "/propostas", label: "Propostas", icon: FileText, ready: true },
      { href: "/arquivos", label: "Arquivos", icon: FolderOpen, ready: true },
    ],
  },
  {
    title: "Prospecção",
    items: [
      { href: "/campanhas", label: "Campanhas", icon: Radar, ready: true },
      { href: "/abordagens", label: "Abordagens", icon: MessageSquareText, ready: true },
      { href: "/bot", label: "Bot WhatsApp", icon: Bot, ready: true },
    ],
  },
  {
    title: "Sistema",
    items: [
      { href: "/automacoes", label: "Automações", icon: Workflow, ready: true },
      { href: "/configuracoes", label: "Configurações", icon: Settings, ready: true },
    ],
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
