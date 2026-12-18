import { PortalShell } from "@/components/portal-shell";
import { requirePortalContext } from "@/lib/portal/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const portal = await requirePortalContext();
  return <PortalShell user={portal.user} tenant={portal.tenant}>{children}</PortalShell>;
}
