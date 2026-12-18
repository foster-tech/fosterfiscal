export const LEGACY_FOSTERTECH_TENANT_ID = "00000000-0000-4000-8000-000000000001";

export const FISCAL_SCOPES = [
  "invoices:create",
  "invoices:read",
  "invoices:transmit",
  "invoices:status",
  "invoices:xml",
] as const;

export type FiscalScope = (typeof FISCAL_SCOPES)[number];
