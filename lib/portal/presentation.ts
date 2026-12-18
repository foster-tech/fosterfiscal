export const statusPresentation: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  draft: { label: "Rascunho", tone: "neutral" },
  issuing: { label: "Emitindo", tone: "info" },
  issue_failed: { label: "Falha na emissão", tone: "danger" },
  received: { label: "Recebida", tone: "info" },
  processing: { label: "Processando", tone: "warning" },
  accepted: { label: "Aceita", tone: "success" },
  accepted_conditional: { label: "Aceita condicional", tone: "warning" },
  rejected: { label: "Rejeitada", tone: "danger" },
  indeterminate: { label: "Indeterminada", tone: "warning" },
  authentication_failed: { label: "Falha de autenticação", tone: "danger" },
  communication_failure: { label: "Falha de comunicação", tone: "danger" },
};

export function statusOf(status: string) {
  return statusPresentation[status] ?? { label: status, tone: "neutral" as const };
}

export function dop(value: string | number): string {
  return new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP", minimumFractionDigits: 2 }).format(Number(value));
}

export function shortDate(value: string | Date): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}
