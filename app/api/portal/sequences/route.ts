import { NextRequest } from "next/server";
import { z } from "zod";

import { assertSameOrigin, portalErrorResponse, requirePortalApi } from "@/lib/portal/http";
import { createPortalSequence } from "@/lib/portal/repository";

export const runtime = "nodejs";

const sequenceSchema = z.object({
  environment: z.enum(["testecf", "ecf"]),
  documentType: z.union([z.literal(31), z.literal(34)]),
  requestNumber: z.string().trim().max(20).optional(),
  authorizationNumber: z.string().trim().min(1).max(20),
  approvedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startNumber: z.number().int().min(1).max(9_999_999_999),
  nextNumber: z.number().int().min(1).max(9_999_999_999),
  endNumber: z.number().int().min(1).max(9_999_999_999),
  expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
}).strict().superRefine((value, context) => {
  if (value.nextNumber < value.startNumber || value.nextNumber > value.endNumber + 1 || value.endNumber < value.startNumber) {
    context.addIssue({ code: "custom", path: ["endNumber"], message: "El rango numérico no es válido." });
  }
  if (value.documentType === 31 && !value.expiresOn) {
    context.addIssue({ code: "custom", path: ["expiresOn"], message: "El rango E31 requiere una fecha de vencimiento." });
  }
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const portal = await requirePortalApi(request, { manage: true });
    const parsed = sequenceSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message ?? "Revisa los datos del rango." }, { status: 400 });
    }
    await createPortalSequence({
      tenantId: portal.tenant.id,
      issuerRnc: portal.tenant.rnc,
      ...parsed.data,
    });
    return Response.json({ created: true }, { status: 201 });
  } catch (error: unknown) {
    return portalErrorResponse(error);
  }
}
