import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { EditionsProvider } from "@/components/providers/editions-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Attos Oficiais 2.0",
    template: "%s | Attos Oficiais 2.0",
  },
  description:
    "Plataforma SaaS de gestão, publicação, pesquisa e inteligência de jornais oficiais da Administração Pública.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-background font-sans text-foreground">
        <EditionsProvider>{children}</EditionsProvider>
      </body>
    </html>
  );
}
