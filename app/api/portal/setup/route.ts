import { needsCard } from "@/lib/billing/cards";
import { NextRequest } from "next/server";
import { z } from "zod";

import { assertSameOrigin, portalErrorResponse, PortalHttpError } from "@/lib/portal/http";
import { createPortalTenant, PortalConflictError } from "@/lib/portal/repository";
import { getPortalContext } from "@/lib/portal/session";

export const runtime = "nodejs";

const setupSchema = z.object({
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  rnc: z.string().transform((value) => value.replace(/\D/g, ""))
    .pipe(z.string().regex(/^(?:\d{9}|\d{11})$/)),
  legalName: z.string().trim().min(2).max(150),
  address: z.string().trim().min(5).max(200),
  additionalInformation: z.string().trim().max(1000).optional(),
}).strict();

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { session, portal } = await getPortalContext(request.headers);
    if (!session) throw new PortalHttpError(401, "Inicia sesión para continuar.");
    if (portal) return Response.json({ tenantId: portal.tenant.id, existing: true });
    if (await needsCard(session.user.id)) {
      throw new PortalHttpError(403, "Registra tu tarjeta antes de activar la empresa.");
    }
    const parsed = setupSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Revisa los datos fiscales de la empresa.", issues: parsed.error.issues }, { status: 400 });
    }
    const tenantId = await createPortalTenant({ userId: session.user.id, ...parsed.data });
    return Response.json({ tenantId, existing: false }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof PortalConflictError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    return portalErrorResponse(error);
  }
}
