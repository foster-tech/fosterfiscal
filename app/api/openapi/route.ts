import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const server = request.nextUrl.origin;
  return NextResponse.json({
    openapi: "3.1.0",
    info: {
      title: "API de facturación FosterFiscal",
      version: "1.0.0",
      description: "Crea borradores e-CF 31 y solo transmite después de una confirmación explícita.",
    },
    servers: [{ url: server }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer" },
      },
      schemas: {
        DraftInput: {
          type: "object",
          required: ["document", "buyer", "items"],
          properties: {
            documentType: { type: "integer", const: 31, default: 31 },
            issueDate: { type: "string", description: "dd-MM-AAAA; omítelo para usar la fecha actual de la República Dominicana" },
            document: {
              type: "object",
              required: ["incomeType", "paymentType", "amountsIncludeTax"],
              properties: {
                incomeType: { type: "string", enum: ["01", "02", "03", "04", "05", "06"] },
                paymentType: { type: "integer", enum: [1, 2] },
                paymentDueDate: { type: "string" },
                amountsIncludeTax: { type: "boolean" },
              },
            },
            buyer: {
              type: "object",
              required: ["rnc", "legalName"],
              properties: {
                rnc: { type: "string" },
                legalName: { type: "string" },
                address: { type: "string" },
                purchaseOrderNumber: { type: "string" },
              },
            },
            items: {
              type: "array",
              minItems: 1,
              items: {
                type: "object",
                required: ["name", "kind", "billingIndicator", "quantity", "unitPrice"],
                properties: {
                  name: { type: "string" },
                  description: { type: "string" },
                  kind: { type: "integer", enum: [1, 2] },
                  billingIndicator: { type: "integer", enum: [1, 2, 3, 4] },
                  quantity: { type: "string" },
                  unitPrice: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      "/api/invoices/drafts": {
        post: {
          operationId: "createInvoiceDraft",
          summary: "Crea y calcula un borrador sin reservar un e-NCF ni transmitir",
          parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } }],
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/DraftInput" } } } },
          responses: { "201": { description: "Borrador creado; incluye el token de confirmación" } },
        },
      },
      "/api/invoices/{id}": {
        get: {
          operationId: "getInvoice",
          summary: "Consulta un borrador o una factura",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: { "200": { description: "Factura encontrada" } },
        },
      },
      "/api/invoices/{id}/transmit": {
        post: {
          operationId: "confirmAndTransmitInvoice",
          summary: "Reserva el e-NCF, firma y transmite únicamente después de la confirmación del usuario",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: {
              type: "object",
              required: ["confirmation", "confirmationToken"],
              properties: {
                confirmation: { type: "string", const: "TRANSMITIR PARA DGII" },
                confirmationToken: { type: "string" },
              },
            } } },
          },
          responses: { "202": { description: "Recibida por la DGII o en espera del resultado" } },
        },
      },
      "/api/invoices/{id}/status": {
        get: {
          operationId: "getInvoiceDgiiStatus",
          summary: "Actualiza el estado oficial de la DGII",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: { "200": { description: "Estado actualizado" } },
        },
      },
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
