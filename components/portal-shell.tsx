"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { BrandMark } from "./brand-mark";
import { Icon, type IconName } from "./icon";

const navigation: Array<{ href: string; label: string; icon: IconName; exact?: boolean }> = [
  { href: "/dashboard", label: "Inicio", icon: "dashboard", exact: true },
  { href: "/dashboard/notas", label: "Facturación", icon: "document" },
  { href: "/dashboard/clientes", label: "Clientes", icon: "user" },
  { href: "/dashboard/inventario", label: "Inventario", icon: "box" },
  { href: "/dashboard/reportes", label: "Reportes", icon: "layers" },
];

const settings: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/dashboard/configuracoes", label: "Configuración", icon: "settings" },
  { href: "/dashboard/configuracoes/api", label: "Tokens de la API", icon: "key" },
  { href: "/dashboard/configuracoes/sequencias", label: "Secuencias", icon: "code" },
  { href: "/dashboard/configuracoes/fatura", label: "Personalizar factura", icon: "palette" },
];

export function PortalShell({
  children,
  user,
  tenant,
}: {
  children: React.ReactNode;
  user: { name: string; email: string };
  tenant: { legalName: string; rnc: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  function active(href: string, exact = false) {
    return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  }

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  const links = (items: typeof navigation) => items.map((item) => (
    <Link
      href={item.href}
      className={active(item.href, item.exact) ? "portal-nav-link active" : "portal-nav-link"}
      key={item.href}
      onClick={() => setOpen(false)}
    >
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </Link>
  ));

  return (
    <div className="portal-layout">
      <button className="portal-mobile-menu" type="button" onClick={() => setOpen(true)} aria-label="Abrir menú">
        <Icon name="menu" />
      </button>
      {open && <button className="portal-scrim" aria-label="Cerrar menú" type="button" onClick={() => setOpen(false)} />}
      <aside className={open ? "portal-sidebar open" : "portal-sidebar"}>
        <div className="portal-brand-row">
          <BrandMark href="/dashboard" />
          <button type="button" onClick={() => setOpen(false)} className="portal-menu-close" aria-label="Cerrar menú"><Icon name="x" /></button>
        </div>
        <div className="tenant-switcher">
          <span className="tenant-avatar">{tenant.legalName.slice(0, 2).toUpperCase()}</span>
          <span><strong>{tenant.legalName}</strong><small>RNC {tenant.rnc}</small></span>
          <Icon name="chevron" />
        </div>
        <nav className="portal-nav" aria-label="Navegación principal">
          <p>Operación</p>
          {links(navigation)}
          <p>Administración</p>
          {links(settings)}
        </nav>
        <div className="portal-sidebar-foot">
          <div className="support-card">
            <span><Icon name="spark" /></span>
            <strong>¿Necesitas ayuda?</strong>
            <small>Comunícate con el equipo de Fiscal Simple.</small>
            <a href="mailto:suporte@fosterfiscal.com">Contactar soporte</a>
          </div>
          <div className="portal-user">
            <span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{user.name}</strong><small>{user.email}</small></span>
            <button type="button" disabled={signingOut} onClick={signOut} aria-label="Cerrar sesión"><Icon name="logout" /></button>
          </div>
        </div>
      </aside>
      <main className="portal-main">{children}</main>
    </div>
  );
}
