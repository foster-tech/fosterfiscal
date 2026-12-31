import type { Metadata } from "next";
import "./globals.css";
import "./home.css";

export const metadata: Metadata = {
  title: {
    default: "Fiscal Simple — Facturación electrónica sin complicaciones",
    template: "%s · Fiscal Simple",
  },
  description: "Emite, consulta y conecta facturas electrónicas con la DGII en un entorno seguro y multiempresa.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-DO">
      <body>{children}</body>
    </html>
  );
}
