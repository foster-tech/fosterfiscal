import { NextRequest } from "next/server";
import { z } from "zod";

import { assertSameOrigin, portalErrorResponse, requirePortalApi } from "@/lib/portal/http";
import { saveInvoiceBranding } from "@/lib/portal/repository";

export const runtime = "nodejs";

const optionalUrl = z.union([z.literal(""), z.string().url().max(1000)]);
const brandingSchema = z.object({
  logoUrl: optionalUrl,
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  contactPhone: z.string().trim().max(60),
  contactEmail: z.union([z.literal(""), z.string().email().max(254)]),
  website: optionalUrl,
  documentTitle: z.string().trim().min(3).max(120),
  footerNote: z.string().trim().min(3).max(1800),
  showLogo: z.boolean(),
}).strict();

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const portal = await requirePortalApi(request, { manage: true });
    const parsed = brandingSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "Revisa los campos de personalización de la factura." }, { status: 400 });
    }
    await saveInvoiceBranding(portal.tenant.id, portal.user.id, parsed.data);
    return Response.json({ saved: true });
  } catch (error: unknown) {
    return portalErrorResponse(error);
  }
}
