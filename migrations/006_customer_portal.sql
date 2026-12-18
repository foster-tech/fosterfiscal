CREATE TABLE IF NOT EXISTS "user" (
  "id" text NOT NULL PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL,
  "image" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" text NOT NULL PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" text NOT NULL PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" text NOT NULL PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "rateLimit" (
  "id" text NOT NULL PRIMARY KEY,
  "key" text NOT NULL UNIQUE,
  "count" integer NOT NULL,
  "lastRequest" bigint NOT NULL
);

CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId");
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId");
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

CREATE TABLE IF NOT EXISTS fiscal_user_memberships (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES fiscal_tenants(id) ON DELETE CASCADE,
  role varchar(16) NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT fiscal_user_memberships_user_unique UNIQUE (user_id),
  CONSTRAINT fiscal_user_memberships_tenant_user_unique UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS fiscal_user_memberships_tenant_idx
  ON fiscal_user_memberships (tenant_id, role);

CREATE TABLE IF NOT EXISTS fiscal_invoice_branding (
  tenant_id uuid PRIMARY KEY REFERENCES fiscal_tenants(id) ON DELETE CASCADE,
  logo_url varchar(1000),
  primary_color char(7) NOT NULL DEFAULT '#123B5D'
    CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color char(7) NOT NULL DEFAULT '#D6A84B'
    CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  contact_phone varchar(60),
  contact_email varchar(254),
  website varchar(300),
  document_title varchar(120) NOT NULL DEFAULT 'FACTURA DE CRÉDITO FISCAL ELECTRÓNICA',
  footer_note varchar(1800) NOT NULL DEFAULT
    'Contribuyente Acogido al Régimen Simplificado de Tributación. RETENCIÓN RST: cuando el adquiriente no esté acogido al RST deberá retener el 100% del ITBIS facturado y pagarlo directamente a la DGII, conforme al Art. 9, Párrafo II, del Decreto 265-19',
  show_logo boolean NOT NULL DEFAULT true,
  updated_by text REFERENCES "user" ("id") ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

INSERT INTO fiscal_invoice_branding (tenant_id)
SELECT id FROM fiscal_tenants
ON CONFLICT (tenant_id) DO NOTHING;
