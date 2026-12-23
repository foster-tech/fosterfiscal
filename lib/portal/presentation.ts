export const statusPresentation: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  draft: { label: "Borrador", tone: "neutral" },
  issuing: { label: "Emitiendo", tone: "info" },
  issue_failed: { label: "Error de emisión", tone: "danger" },
  received: { label: "Recibido", tone: "info" },
  processing: { label: "En proceso", tone: "warning" },
  accepted: { label: "Aceptado", tone: "success" },
  accepted_conditional: { label: "Aceptado condicional", tone: "warning" },
  rejected: { label: "Rechazado", tone: "danger" },
  indeterminate: { label: "Indeterminado", tone: "warning" },
  authentication_failed: { label: "Error de autenticación", tone: "danger" },
  communication_failure: { label: "Error de comunicación", tone: "danger" },
};

export function statusOf(status: string) {
  return statusPresentation[status] ?? { label: status, tone: "neutral" as const };
}

export function dop(value: string | number): string {
  return new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP", minimumFractionDigits: 2 }).format(Number(value));
}

export function shortDate(value: string | Date): string {
  let date: Date;
  if (typeof value === "string") {
    const fiscalDate = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
    const isoDate = fiscalDate
      ? `${fiscalDate[3]}-${fiscalDate[2]}-${fiscalDate[1]}`
      : value.trim();
    date = new Date(isoDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      && (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== isoDate)) {
      return "—";
    }
  } else {
    date = value;
  }
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-DO", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
