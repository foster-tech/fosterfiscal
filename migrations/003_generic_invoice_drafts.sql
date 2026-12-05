ALTER TABLE dgii_ecf_submissions
  DROP CONSTRAINT IF EXISTS dgii_ecf_submissions_environment_check;

ALTER TABLE dgii_ecf_submissions
  ADD CONSTRAINT dgii_ecf_submissions_environment_check
  CHECK (environment IN ('testecf', 'ecf'));

CREATE TABLE IF NOT EXISTS dgii_ecf_sequences (
  id uuid PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('testecf', 'ecf')),
  issuer_rnc varchar(11) NOT NULL,
  document_type smallint NOT NULL CHECK (document_type = 31),
  prefix varchar(3) NOT NULL CHECK (prefix = 'E31'),
  next_number bigint NOT NULL CHECK (next_number >= 1),
  end_number bigint NOT NULL CHECK (end_number >= next_number),
  expires_on date NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT dgii_ecf_sequences_scope_unique
    UNIQUE (environment, issuer_rnc, document_type, prefix)
);

CREATE TABLE IF NOT EXISTS invoice_drafts (
  id uuid PRIMARY KEY,
  environment text NOT NULL CHECK (environment IN ('testecf', 'ecf')),
  issuer_rnc varchar(11) NOT NULL,
  document_type smallint NOT NULL CHECK (document_type = 31),
  idempotency_key varchar(200) NOT NULL,
  input_hash char(64) NOT NULL,
  payload jsonb NOT NULL,
  totals jsonb NOT NULL,
  status varchar(32) NOT NULL CHECK (status IN (
    'draft', 'issuing', 'issue_failed', 'received', 'processing',
    'accepted', 'accepted_conditional', 'rejected', 'indeterminate',
    'authentication_failed', 'communication_failure'
  )),
  confirmation_expires_at timestamptz NOT NULL,
  encf varchar(13),
  sequence_expiration_date date,
  submission_id uuid REFERENCES dgii_ecf_submissions(id),
  diagnostic jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT invoice_drafts_environment_idempotency_unique
    UNIQUE (environment, idempotency_key),
  CONSTRAINT invoice_drafts_environment_document_unique
    UNIQUE (environment, issuer_rnc, encf)
);

CREATE INDEX IF NOT EXISTS invoice_drafts_submission_idx
  ON invoice_drafts (submission_id)
  WHERE submission_id IS NOT NULL;

COMMENT ON TABLE invoice_drafts IS
  'Rascunhos nao fiscais; o e-NCF so e reservado durante a confirmacao explicita.';
