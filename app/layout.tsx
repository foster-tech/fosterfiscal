import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FosterFiscal — Facturación electrónica sin complicaciones",
    template: "%s · FosterFiscal",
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
