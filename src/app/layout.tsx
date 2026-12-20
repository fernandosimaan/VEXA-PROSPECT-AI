import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Vexa Prospect AI", template: "%s · Vexa Prospect AI" },
  description: "CRM, prospecção e inteligência comercial da Vexa Flows.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c0619",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* aplica o tema salvo antes da primeira pintura (padrão: escuro) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("vpa-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
