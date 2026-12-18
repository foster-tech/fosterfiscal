import { NextRequest } from "next/server";

import { assertSameOrigin, portalErrorResponse, requirePortalApi } from "@/lib/portal/http";
import { revokePortalApiKey } from "@/lib/portal/repository";

export const runtime = "nodejs";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const portal = await requirePortalApi(request, { manage: true });
    const { id } = await context.params;
    const revoked = await revokePortalApiKey(portal.tenant.id, id);
    return revoked
      ? Response.json({ revoked: true })
      : Response.json({ error: "Chave não encontrada ou já revogada." }, { status: 404 });
  } catch (error: unknown) {
    return portalErrorResponse(error);
  }
}
