import { NextRequest, NextResponse } from "next/server";

import {
  authorizeFiscalAdmin,
  noStoreJson,
} from "@/lib/dgii/access";
import {
  FiscalTenantOnboardingError,
  onboardFiscalTenant,
} from "@/lib/tenants/onboarding";
import { CertificateConfigurationError } from "@/lib/dgii/xml-signature";
import { TenantSecretConfigurationError } from "@/lib/tenants/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_REQUEST_BYTES = 512 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const access = authorizeFiscalAdmin(request);
  if (!access.authorized) return access.response;
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return noStoreJson({ success: false, error: "Use Content-Type application/json" }, 415);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      return noStoreJson({ success: false, error: "O corpo excede 512 KiB" }, 413);
    }
    raw = JSON.parse(body);
  } catch {
    return noStoreJson({ success: false, error: "O corpo deve conter JSON valido" }, 400);
  }

  try {
    const onboarding = await onboardFiscalTenant(raw);
    return noStoreJson({
      success: true,
      onboarding,
      mcp: {
        url: new URL("/mcp", request.url).toString(),
        authorization: "Bearer",
        bearerToken: onboarding.apiKey.token,
      },
      warning: "O token e retornado somente agora; armazene-o em um cofre e nao envie o certificado ao agente.",
    }, 201);
  } catch (error: unknown) {
    if (error instanceof FiscalTenantOnboardingError) {
      return noStoreJson({
        success: false,
        error: error.message,
        code: error.code,
        issues: error.issues,
      }, error.httpStatus);
    }
    if (error instanceof CertificateConfigurationError) {
      return noStoreJson({ success: false, error: error.message, code: "certificate" }, 400);
    }
    if (error instanceof TenantSecretConfigurationError) {
      return noStoreJson({ success: false, error: error.message, code: "configuration" }, 503);
    }
    console.error("Falha interna no onboarding fiscal", {
      type: error instanceof Error ? error.name : "UnknownError",
    });
    return noStoreJson({ success: false, error: "Falha interna ao cadastrar a empresa" }, 500);
  }
}
