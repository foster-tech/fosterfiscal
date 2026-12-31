import { requirePortalContext, canManagePortal } from "@/lib/portal/session";
import { getReport } from "@/lib/gestion/reports";
import { Worksheet } from "@/components/worksheet";
import "../gestion.css";
export const metadata = { title: "Reportes fiscales" };
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; period?: string }>;
}) {
  const portal = await requirePortalContext();
  if (!canManagePortal(portal))
    return (
      <div className="portal-page">
        <h1>Reportes fiscales</h1>
        <p>
          Solo el propietario y los administradores pueden consultar los
          reportes.
        </p>
      </div>
    );
  const params = await searchParams;
  const report = params.report === "IR-2" ? "IR-2" : "IT-1";
  const today = new Date(Date.now() - 14400000);
  const fallback =
    report === "IT-1"
      ? today.toISOString().slice(0, 7)
      : String(today.getUTCFullYear() - 1) + "-12";
  const period =
    typeof params.period === "string" &&
    /^20\d\d-(0[1-9]|1[012])$/.test(params.period)
      ? params.period
      : fallback;
  const data = await getReport(portal.tenant.id, report, period);
  return (
    <Worksheet
      key={report + period}
      report={report}
      period={period}
      name={portal.tenant.legalName}
      rnc={portal.tenant.rnc}
      {...data}
    />
  );
}
