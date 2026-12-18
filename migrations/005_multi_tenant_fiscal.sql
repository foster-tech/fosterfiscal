CREATE TABLE IF NOT EXISTS fiscal_tenants (
  id uuid PRIMARY KEY,
  slug varchar(80) NOT NULL,
  issuer_rnc varchar(11) NOT NULL,
  legal_name varchar(150) NOT NULL,
  address varchar(200) NOT NULL,
  additional_information varchar(1000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT fiscal_tenants_slug_unique UNIQUE (slug),
  CONSTRAINT fiscal_tenants_issuer_rnc_unique UNIQUE (issuer_rnc),
  CONSTRAINT fiscal_tenants_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT fiscal_tenants_rnc_check CHECK (issuer_rnc ~ '^([0-9]{9}|[0-9]{11})$')
);

CREATE TABLE IF NOT EXISTS fiscal_tenant_environments (
  tenant_id uuid NOT NULL REFERENCES fiscal_tenants(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('testecf', 'ecf')),
  submission_enabled boolean NOT NULL DEFAULT false,
  certificate_fingerprint_sha256 char(64),
  certificate_valid_from timestamptz,
  certificate_valid_to timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, environment)
);

CREATE TABLE IF NOT EXISTS fiscal_tenant_secrets (
  tenant_id uuid NOT NULL,
  environment text NOT NULL,
  secret_ciphertext bytea NOT NULL,
  secret_iv bytea NOT NULL,
  secret_auth_tag bytea NOT NULL,
  key_version smallint NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, environment),
  CONSTRAINT fiscal_tenant_secrets_environment_fkey
    FOREIGN KEY (tenant_id, environment)
    REFERENCES fiscal_tenant_environments(tenant_id, environment)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fiscal_api_keys (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  environment text NOT NULL,
  name varchar(100) NOT NULL,
  token_prefix varchar(24) NOT NULL,
  token_hash char(64) NOT NULL,
  scopes text[] NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT fiscal_api_keys_token_hash_unique UNIQUE (token_hash),
  CONSTRAINT fiscal_api_keys_token_hash_check CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT fiscal_api_keys_scopes_check CHECK (cardinality(scopes) > 0),
  CONSTRAINT fiscal_api_keys_environment_fkey
    FOREIGN KEY (tenant_id, environment)
    REFERENCES fiscal_tenant_environments(tenant_id, environment)
    ON DELETE CASCADE
);

COMMENT ON TABLE fiscal_tenant_secrets IS
  'Credenciais fiscais cifradas na aplicacao com AES-256-GCM e AAD por empresa/ambiente.';
COMMENT ON COLUMN fiscal_api_keys.token_hash IS
  'SHA-256 do token; o token em claro e retornado somente no cadastro.';

INSERT INTO fiscal_tenants (
  id, slug, issuer_rnc, legal_name, address
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'fostertech-legacy',
  '132071506',
  'FOSTERTECH SOLUTIONS SRL',
  'Santo Domingo, Republica Dominicana'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO fiscal_tenant_environments (tenant_id, environment, submission_enabled)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'testecf', false),
  ('00000000-0000-4000-8000-000000000001', 'ecf', false)
ON CONFLICT (tenant_id, environment) DO NOTHING;

ALTER TABLE dgii_ecf_submissions
  ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE invoice_drafts
  ADD COLUMN IF NOT EXISTS tenant_id uuid;
ALTER TABLE dgii_ecf_sequences
  ADD COLUMN IF NOT EXISTS tenant_id uuid;

UPDATE dgii_ecf_submissions
SET tenant_id = '00000000-0000-4000-8000-000000000001'
WHERE tenant_id IS NULL;
UPDATE invoice_drafts
SET tenant_id = '00000000-0000-4000-8000-000000000001'
WHERE tenant_id IS NULL;
UPDATE dgii_ecf_sequences
SET tenant_id = '00000000-0000-4000-8000-000000000001'
WHERE tenant_id IS NULL;

ALTER TABLE dgii_ecf_submissions ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE invoice_drafts ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE dgii_ecf_sequences ALTER COLUMN tenant_id SET NOT NULL;

-- Compatibilidade de rollout: a versao anterior do backend ainda nao envia
-- tenant_id. O codigo multiempresa sempre o informa explicitamente. Remova
-- estes defaults depois que todos os ambientes estiverem no novo backend.
ALTER TABLE dgii_ecf_submissions
  ALTER COLUMN tenant_id SET DEFAULT '00000000-0000-4000-8000-000000000001';
ALTER TABLE invoice_drafts
  ALTER COLUMN tenant_id SET DEFAULT '00000000-0000-4000-8000-000000000001';
ALTER TABLE dgii_ecf_sequences
  ALTER COLUMN tenant_id SET DEFAULT '00000000-0000-4000-8000-000000000001';

-- A FK composta de invoice_drafts depende da chave (tenant_id, id) das
-- submissoes. Remova primeiro a dependente para permitir reaplicar a migracao.
ALTER TABLE invoice_drafts
  DROP CONSTRAINT IF EXISTS invoice_drafts_tenant_submission_fkey;

ALTER TABLE dgii_ecf_submissions
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_environment_document_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_environment_idempotency_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_tenant_environment_fkey,
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_tenant_id_id_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_tenant_document_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_tenant_idempotency_unique;

ALTER TABLE dgii_ecf_submissions
  ADD CONSTRAINT dgii_ecf_submissions_tenant_environment_fkey
    FOREIGN KEY (tenant_id, environment)
    REFERENCES fiscal_tenant_environments(tenant_id, environment),
  ADD CONSTRAINT dgii_ecf_submissions_tenant_id_id_unique
    UNIQUE (tenant_id, id),
  ADD CONSTRAINT dgii_ecf_submissions_tenant_document_unique
    UNIQUE (tenant_id, environment, issuer_rnc, encf),
  ADD CONSTRAINT dgii_ecf_submissions_tenant_idempotency_unique
    UNIQUE (tenant_id, environment, idempotency_key);

ALTER TABLE invoice_drafts
  DROP CONSTRAINT IF EXISTS invoice_drafts_environment_idempotency_unique,
  DROP CONSTRAINT IF EXISTS invoice_drafts_environment_document_unique,
  DROP CONSTRAINT IF EXISTS invoice_drafts_submission_id_fkey,
  DROP CONSTRAINT IF EXISTS invoice_drafts_tenant_environment_fkey,
  DROP CONSTRAINT IF EXISTS invoice_drafts_tenant_submission_fkey,
  DROP CONSTRAINT IF EXISTS invoice_drafts_tenant_idempotency_unique,
  DROP CONSTRAINT IF EXISTS invoice_drafts_tenant_document_unique;

ALTER TABLE invoice_drafts
  ADD CONSTRAINT invoice_drafts_tenant_environment_fkey
    FOREIGN KEY (tenant_id, environment)
    REFERENCES fiscal_tenant_environments(tenant_id, environment),
  ADD CONSTRAINT invoice_drafts_tenant_submission_fkey
    FOREIGN KEY (tenant_id, submission_id)
    REFERENCES dgii_ecf_submissions(tenant_id, id),
  ADD CONSTRAINT invoice_drafts_tenant_idempotency_unique
    UNIQUE (tenant_id, environment, idempotency_key),
  ADD CONSTRAINT invoice_drafts_tenant_document_unique
    UNIQUE (tenant_id, environment, issuer_rnc, encf);

DROP INDEX IF EXISTS dgii_ecf_sequences_authorization_unique;
DROP INDEX IF EXISTS dgii_ecf_sequences_tenant_authorization_unique;

ALTER TABLE dgii_ecf_sequences
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_environment_range_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_tenant_environment_fkey,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_tenant_range_unique;

ALTER TABLE dgii_ecf_sequences
  ADD CONSTRAINT dgii_ecf_sequences_tenant_environment_fkey
    FOREIGN KEY (tenant_id, environment)
    REFERENCES fiscal_tenant_environments(tenant_id, environment),
  ADD CONSTRAINT dgii_ecf_sequences_tenant_range_unique
    UNIQUE (tenant_id, environment, issuer_rnc, prefix, start_number, end_number);

CREATE UNIQUE INDEX dgii_ecf_sequences_tenant_authorization_unique
  ON dgii_ecf_sequences (tenant_id, environment, issuer_rnc, authorization_number)
  WHERE authorization_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS invoice_drafts_tenant_created_idx
  ON invoice_drafts (tenant_id, environment, created_at DESC);
CREATE INDEX IF NOT EXISTS dgii_ecf_submissions_tenant_created_idx
  ON dgii_ecf_submissions (tenant_id, environment, created_at DESC);
CREATE INDEX IF NOT EXISTS dgii_ecf_sequences_tenant_active_idx
  ON dgii_ecf_sequences (tenant_id, environment, document_type, active);
CREATE INDEX IF NOT EXISTS fiscal_api_keys_tenant_idx
  ON fiscal_api_keys (tenant_id, environment)
  WHERE revoked_at IS NULL;
