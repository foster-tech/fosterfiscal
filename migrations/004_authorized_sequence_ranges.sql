ALTER TABLE dgii_ecf_sequences
  ADD COLUMN IF NOT EXISTS request_number varchar(20),
  ADD COLUMN IF NOT EXISTS authorization_number varchar(20),
  ADD COLUMN IF NOT EXISTS approved_on date,
  ADD COLUMN IF NOT EXISTS start_number bigint;

UPDATE dgii_ecf_sequences
SET start_number = next_number
WHERE start_number IS NULL;

ALTER TABLE dgii_ecf_sequences
  ALTER COLUMN start_number SET NOT NULL,
  ALTER COLUMN expires_on DROP NOT NULL;

ALTER TABLE dgii_ecf_sequences
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_document_type_check,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_prefix_check,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_end_number_check,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_scope_unique,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_type_prefix_check,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_bounds_check,
  DROP CONSTRAINT IF EXISTS dgii_ecf_sequences_environment_range_unique;

ALTER TABLE dgii_ecf_sequences
  ADD CONSTRAINT dgii_ecf_sequences_type_prefix_check CHECK (
    (document_type = 31 AND prefix = 'E31') OR
    (document_type = 34 AND prefix = 'E34')
  ),
  ADD CONSTRAINT dgii_ecf_sequences_bounds_check CHECK (
    start_number >= 1 AND
    end_number >= start_number AND
    next_number >= start_number AND
    next_number <= end_number + 1
  ),
  ADD CONSTRAINT dgii_ecf_sequences_environment_range_unique
    UNIQUE (environment, issuer_rnc, prefix, start_number, end_number);

CREATE UNIQUE INDEX IF NOT EXISTS dgii_ecf_sequences_authorization_unique
  ON dgii_ecf_sequences (environment, issuer_rnc, authorization_number)
  WHERE authorization_number IS NOT NULL;
