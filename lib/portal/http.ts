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
    throw new PortalHttpError(403, "El origen de la solicitud no está permitido.");
  }
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    throw new PortalHttpError(403, "El origen de la solicitud no está permitido.");
  }
}

export async function requirePortalApi(
  request: NextRequest,
  options: { manage?: boolean } = {},
): Promise<PortalContext> {
  const { session, portal } = await getPortalContext(request.headers);
  if (!session) throw new PortalHttpError(401, "Inicia sesión para continuar.");
  if (!portal) throw new PortalHttpError(409, "Completa el registro de la empresa.");
  if (options.manage && !canManagePortal(portal)) {
    throw new PortalHttpError(403, "Tu perfil no puede modificar esta configuración.");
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
      { error: "Esta configuración entra en conflicto con un registro existente." },
      { status: 409 },
    );
  }
  if (code === "23503" || code === "23514") {
    return Response.json(
      { error: "Los datos proporcionados no son válidos para esta empresa." },
      { status: 400 },
    );
  }
  console.error("Portal API error", error);
  return Response.json({ error: "No fue posible completar la operación." }, { status: 500 });
}
