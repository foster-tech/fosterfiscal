import "server-only";

import type { NextRequest } from "next/server";

import { canManagePortal, getPortalContext, type PortalContext } from "./session";

export class PortalHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "PortalHttpError";
  }
}

export function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    throw new PortalHttpError(403, "Origem da solicitação não permitida.");
  }
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    throw new PortalHttpError(403, "Origem da solicitação não permitida.");
  }
}

export async function requirePortalApi(
  request: NextRequest,
  options: { manage?: boolean } = {},
): Promise<PortalContext> {
  const { session, portal } = await getPortalContext(request.headers);
  if (!session) throw new PortalHttpError(401, "Faça login para continuar.");
  if (!portal) throw new PortalHttpError(409, "Conclua o cadastro da empresa.");
  if (options.manage && !canManagePortal(portal)) {
    throw new PortalHttpError(403, "Seu perfil não pode alterar esta configuração.");
  }
  return portal;
}

export function portalErrorResponse(error: unknown): Response {
  if (error instanceof PortalHttpError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const code = error && typeof error === "object" && "code" in error
    ? String((error as { code: unknown }).code)
    : "";
  if (code === "23505" || code === "23P01") {
    return Response.json(
      { error: "Esta configuração conflita com um registro existente." },
      { status: 409 },
    );
  }
  if (code === "23503" || code === "23514") {
    return Response.json(
      { error: "Os dados informados não são válidos para esta empresa." },
      { status: 400 },
    );
  }
  console.error("Portal API error", error);
  return Response.json({ error: "Não foi possível concluir a operação." }, { status: 500 });
}
