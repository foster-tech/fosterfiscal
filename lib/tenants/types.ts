import type { SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import type { InvoiceRuntimeConfig } from "@/lib/invoices/service";
import type { FiscalScope } from "./constants";

export type TenantSecretBundle = {
  p12Base64: string;
  certificatePassword: string;
  confirmationSecret: string;
  storageEncryptionKeyBase64: string;
};

export type FiscalRequestContext = {
  tenantId: string;
  tenantSlug: string;
  environment: SubmissionEnvironment;
  apiKeyId: string | null;
  scopes: readonly FiscalScope[];
  legacy: boolean;
  config: InvoiceRuntimeConfig;
};

export function hasFiscalScope(
  context: FiscalRequestContext,
  scope: FiscalScope,
): boolean {
  return context.scopes.includes(scope);
}
