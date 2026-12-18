import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { invoiceRuntimeConfig } from "@/lib/invoices/service";
import {
  FISCAL_SCOPES,
  type FiscalScope,
} from "@/lib/tenants/constants";
import { findFiscalContextByToken } from "@/lib/tenants/repository";
import { hasFiscalScope, type FiscalRequestContext } from "@/lib/tenants/types";

export type AccessCheck =
  | { authorized: true }
  | { authorized: false; response: NextResponse };

export type FiscalAccessCheck =
  | { authorized: true; context: FiscalRequestContext }
  | { authorized: false; response: NextResponse };

function tokenMatches(receivedToken: string | null, expectedToken: string): boolean {
  if (!receivedToken) return false;

  const receivedDigest = createHash("sha256").update(receivedToken).digest();
  const expectedDigest = createHash("sha256").update(expectedToken).digest();
  return timingSafeEqual(receivedDigest, expectedDigest);
}

function bearerToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  return match?.[1]?.trim() || null;
}

export function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Expires: "0",
      Pragma: "no-cache",
    },
  });
}

export function authorizeDgiiTest(request: NextRequest): AccessCheck {
  const expectedToken = process.env.DGII_TEST_TOKEN;

  if (!expectedToken) {
    return {
      authorized: false,
      response: noStoreJson(
        { error: "Diagnostico indisponivel: configuracao ausente" },
        503,
      ),
    };
  }

  if (!tokenMatches(request.headers.get("x-dgii-test-token"), expectedToken)) {
    return {
      authorized: false,
      response: noStoreJson({ error: "Nao autorizado" }, 401),
    };
  }

  return { authorized: true };
}

function legacyFiscalContext(): FiscalRequestContext {
  const config = invoiceRuntimeConfig();
  return {
    tenantId: config.tenantId,
    tenantSlug: "fostertech-legacy",
    environment: config.environment,
    apiKeyId: null,
    scopes: FISCAL_SCOPES,
    legacy: true,
    config,
  };
}

/** Autorizacao multiempresa usada por integracoes, inclusive ChatGPT/MCP. */
export async function authorizeFiscalApi(
  request: NextRequest,
  requiredScope?: FiscalScope,
): Promise<FiscalAccessCheck> {
  const expectedToken = process.env.FISCAL_API_TOKEN ?? process.env.DGII_TEST_TOKEN;
  const received = request.headers.get("x-fiscal-api-token") ?? bearerToken(request);
  if (!received) {
    return { authorized: false, response: noStoreJson({ error: "Nao autorizado" }, 401) };
  }

  try {
    const context = expectedToken && tokenMatches(received, expectedToken)
      ? legacyFiscalContext()
      : await findFiscalContextByToken(received);
    if (!context) {
      return { authorized: false, response: noStoreJson({ error: "Nao autorizado" }, 401) };
    }
    if (requiredScope && !hasFiscalScope(context, requiredScope)) {
      return {
        authorized: false,
        response: noStoreJson({ error: "Token sem permissao para esta operacao" }, 403),
      };
    }
    return { authorized: true, context };
  } catch (error: unknown) {
    console.error("Falha ao resolver o contexto fiscal", {
      type: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      authorized: false,
      response: noStoreJson({ error: "API fiscal indisponivel" }, 503),
    };
  }
}

export function authorizeFiscalAdmin(request: NextRequest): AccessCheck {
  const expectedToken = process.env.FISCAL_ADMIN_TOKEN;
  if (!expectedToken) {
    return {
      authorized: false,
      response: noStoreJson({ error: "Administracao fiscal indisponivel" }, 503),
    };
  }
  const received = request.headers.get("x-fiscal-admin-token") ?? bearerToken(request);
  if (!tokenMatches(received, expectedToken)) {
    return { authorized: false, response: noStoreJson({ error: "Nao autorizado" }, 401) };
  }
  return { authorized: true };
}

export function executionContext(): {
  environment: string;
  region: string;
} {
  const isVercel = process.env.VERCEL === "1";

  return {
    environment:
      process.env.VERCEL_ENV ??
      (isVercel ? "vercel" : process.env.NODE_ENV ?? "unknown"),
    region: process.env.VERCEL_REGION ?? (isVercel ? "unknown" : "local"),
  };
}
