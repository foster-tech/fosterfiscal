import { NextRequest } from "next/server";
import { getPortalContext } from "@/lib/portal/session";
import { finish } from "@/lib/billing/cards";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ nonce: string }> },
) {
  let ok = false;
  try {
    const { session, portal } = await getPortalContext(req.headers);
    if (session && !portal) {
      ok = await finish(
        session.user.id,
        session.session.id,
        (await ctx.params).nonce,
        req.nextUrl.searchParams,
      );
    }
  } catch {
    // Never log the provider response, card token or query string.
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: ok ? "/registro/empresa" : "/registro/tarjeta?estado=error",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
