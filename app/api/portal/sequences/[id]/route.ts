import { NextRequest } from "next/server";

import { assertSameOrigin, portalErrorResponse, requirePortalApi } from "@/lib/portal/http";
import { deactivatePortalSequence } from "@/lib/portal/repository";

export const runtime = "nodejs";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const portal = await requirePortalApi(request, { manage: true });
    const { id } = await context.params;
    const deactivated = await deactivatePortalSequence(portal.tenant.id, id);
    return deactivated
      ? Response.json({ deactivated: true })
      : Response.json({ error: "Faixa não encontrada ou já inativa." }, { status: 404 });
  } catch (error: unknown) {
    return portalErrorResponse(error);
  }
}
