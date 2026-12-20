import { NextRequest, NextResponse } from "next/server";
import { fiscalConfig } from "@/lib/portal/fiscal";
import {
  inboundErrorResponse,
  multipartXml,
  xmlResponse,
  emptyResponse,
} from "@/lib/dgii/inbound/http";
import { PostgresInboundRepository } from "@/lib/dgii/inbound/repository";
import {
  createAuthenticationSeed,
  validateCertificateAndIssueToken,
  authenticationTokenXml,
  receiveEcf,
  receiveCommercialApproval,
} from "@/lib/dgii/inbound/service";
export const maxDuration = 30;
async function handler(
  request: NextRequest,
  context: {
    params: Promise<{
      tenant: string;
      env: string;
      service: string;
      method: string;
    }>;
  },
) {
  const { tenant, env, service, method } = await context.params;
  if (!/^[a-f0-9-]{36}$/.test(tenant) || (env !== "ecf" && env !== "testecf"))
    return new NextResponse(null, { status: 404 });
  try {
    const fiscal = await fiscalConfig(tenant, env);
    const scope = tenant + "/" + env;
    const config = {
      ...fiscal.submission,
      receiverRnc: fiscal.issuer.rnc,
      scope,
    };
    const repo = new PostgresInboundRepository(scope);
    const route = [request.method, service, method].join("/").toLowerCase();
    switch (route) {
      case "get/autenticacion/semilla":
        return xmlResponse(await createAuthenticationSeed(repo));
      case "post/autenticacion/validacioncertificado": {
        const result = await validateCertificateAndIssueToken(
          await multipartXml(request),
          config,
          repo,
        );
        return request.headers.get("accept")?.includes("xml")
          ? xmlResponse(authenticationTokenXml(result))
          : NextResponse.json(
              {
                token: result.token,
                expira: result.expiresAt,
                expedido: result.issuedAt,
              },
              { headers: { "Cache-Control": "no-store" } },
            );
      }
      case "post/recepcion/ecf":
        return xmlResponse(
          (
            await receiveEcf(
              await multipartXml(request),
              request.headers.get("authorization"),
              config,
              repo,
            )
          ).xml,
        );
      case "post/aprobacioncomercial/ecf":
        await receiveCommercialApproval(
          await multipartXml(request),
          request.headers.get("authorization"),
          config,
          repo,
        );
        return emptyResponse();
      default:
        return new NextResponse(null, { status: 404 });
    }
  } catch (e) {
    return inboundErrorResponse(e);
  }
}
export { handler as GET, handler as POST };
