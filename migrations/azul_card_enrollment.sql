-- Apply separately before enabling AZUL_CARD_MODE. Never store PAN or CVV.
CREATE TABLE IF NOT EXISTS fiscal_card_enrollments (
  user_id text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('test', 'live')),
  merchant_id text NOT NULL,
  session_digest text,
  challenge_digest text UNIQUE,
  consent_at timestamptz NOT NULL,
  consent_version text NOT NULL,
  verified_at timestamptz,
  encrypted_token text,
  token_digest text UNIQUE,
  expires_ym char(6),
  PRIMARY KEY (user_id, environment, merchant_id),
  CHECK (
    (verified_at IS NULL AND challenge_digest IS NOT NULL AND session_digest IS NOT NULL
      AND encrypted_token IS NULL AND token_digest IS NULL AND expires_ym IS NULL)
    OR
    (verified_at IS NOT NULL AND challenge_digest IS NULL AND session_digest IS NULL
      AND encrypted_token IS NOT NULL AND token_digest IS NOT NULL AND expires_ym IS NOT NULL)
  )
);
