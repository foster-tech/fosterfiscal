import { NextRequest } from "next/server";
import { z } from "zod";

import { assertSameOrigin, portalErrorResponse, requirePortalApi } from "@/lib/portal/http";
import { createPortalApiKey } from "@/lib/portal/repository";
import { FISCAL_SCOPES } from "@/lib/tenants/constants";

export const runtime = "nodejs";

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  environment: z.enum(["testecf", "ecf"]),
  scopes: z.array(z.enum(FISCAL_SCOPES)).min(1).max(FISCAL_SCOPES.length).optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const portal = await requirePortalApi(request, { manage: true });
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Revisa el nombre, el entorno y los permisos del token." }, { status: 400 });
    }
    const result = await createPortalApiKey({
      tenantId: portal.tenant.id,
      ...parsed.data,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
    });
    return Response.json({ ...result, returnedOnce: true }, { status: 201 });
  } catch (error: unknown) {
    return portalErrorResponse(error);
  }
}
