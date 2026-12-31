import { writeVoucher } from "@/lib/gestion/vouchers";
import { InvalidVoucher } from "@/lib/gestion/formats";
import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  requirePortalApi,
  PortalHttpError,
  portalErrorResponse,
} from "@/lib/portal/http";
import { movements, saveRecord, Validation } from "@/lib/gestion/store";
import { saveTax } from "@/lib/gestion/reports";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requirePortalApi(req);
    const product = z.uuid().safeParse(req.nextUrl.searchParams.get("product"));
    if (!product.success) throw new PortalHttpError(400, "Producto inválido.");
    return Response.json(await movements(tenant.id, product.data), { headers });
  } catch (error) {
    return portalErrorResponse(error);
  }
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { tenant, user } = await requirePortalApi(req, { manage: true });
    if (
      !req.headers.get("content-type")?.includes("application/json") ||
      Number(req.headers.get("content-length")) > 24000
    )
      throw new PortalHttpError(400, "Solicitud inválida.");
    const data = await req.json();
    if (data?.action === "voucher") {
      try {
        await writeVoucher(tenant.id, user.id, data);
      } catch (e) {
        if (e instanceof InvalidVoucher || e instanceof z.ZodError)
          return Response.json(
            {
              error:
                e instanceof InvalidVoucher
                  ? e.message
                  : "Verifica los datos del comprobante.",
            },
            { status: 400 },
          );
        if ((e as { code?: string })?.code === "23505")
          return Response.json(
            { error: "El comprobante ya está registrado para este período." },
            { status: 409 },
          );
        throw e;
      }
      return Response.json({ ok: true }, { headers });
    }
    if (data?.action === "tax")
      return Response.json(
        { version: await saveTax(tenant.id, user.id, data) },
        { headers },
      );
    await saveRecord(tenant.id, user.id, data);
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    if (error instanceof Validation)
      return Response.json({ error: error.message }, { status: 409 });
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return Response.json(
        {
          error:
            "Revisa los campos. Usa un RNC de 9 dígitos o una cédula de 11 y cantidades válidas.",
        },
        { status: 400 },
      );
    if ((error as { code?: string })?.code === "23505")
      return Response.json(
        { error: "Ya existe ese RNC, cédula o código en tu empresa." },
        { status: 409 },
      );
    if (error instanceof PortalHttpError) return portalErrorResponse(error);
    return Response.json(
      { error: "No se pudo guardar. Revisa los datos e inténtalo de nuevo." },
      { status: 500 },
    );
  }
}
