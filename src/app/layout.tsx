import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Vexa Prospect AI", template: "%s · Vexa Prospect AI" },
  description: "CRM, prospecção e inteligência comercial da Vexa Flows.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c0619",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
