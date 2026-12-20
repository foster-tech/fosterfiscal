import type { NextConfig } from "next";

const fiscalRuntimeFiles = [
  "./schemas/dgii/ecf-31-v1.0.xsd",
  "./schemas/dgii/ecf-34-v1.0.xsd",
  "./node_modules/xmllint-wasm/package.json",
  "./node_modules/xmllint-wasm/index-node.js",
  "./node_modules/xmllint-wasm/xmllint-node.js",
  "./node_modules/xmllint-wasm/xmllint.wasm",
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["xmllint-wasm"],
  async rewrites() {
    return [
      {
        source: "/fe/autenticacion/api/validacionCertificado",
        destination: "/fe/autenticacion/api/validacioncertificado",
      },
    ];
  },
  outputFileTracingIncludes: {
    "/api/dgii/ecf/**": fiscalRuntimeFiles,
    "/api/invoices/**": fiscalRuntimeFiles,
    "/mcp": fiscalRuntimeFiles,
    "/api/portal/fiscal": fiscalRuntimeFiles,
  },
};

export default nextConfig;
