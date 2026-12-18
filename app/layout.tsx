import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FosterFiscal — Faturação eletrônica sem complicação",
    template: "%s · FosterFiscal",
  },
  description: "Emita, acompanhe e integre faturas eletrônicas com a DGII em um ambiente seguro e multiempresa.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
