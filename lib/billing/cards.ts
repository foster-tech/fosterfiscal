import "server-only";
import { randomBytes } from "node:crypto";
import { database } from "@/lib/database";
import {
  config,
  enrollment,
  fingerprint,
  mode,
  protect,
  verifiedToken,
} from "./azul";

export async function needsCard(user: string) {
  if (!mode()) return false;
  const c = config();
  const [card] = await database()`
    SELECT 1 FROM fiscal_card_enrollments
    WHERE user_id=${user} AND environment=${c.env} AND merchant_id=${c.id}
    AND verified_at IS NOT NULL AND expires_ym >= to_char(now() AT TIME ZONE 'UTC','YYYYMM')`;
  return !card;
}

export async function start(user: string, session: string) {
  const c = config();
  const nonce = randomBytes(32).toString("hex");
  const [attempt] = await database()`
    INSERT INTO fiscal_card_enrollments
      (user_id,environment,merchant_id,session_digest,challenge_digest,consent_at,consent_version)
    VALUES (${user},${c.env},${c.id},${fingerprint(session)},${fingerprint(nonce)},now(),'free-5-v1')
    ON CONFLICT (user_id,environment,merchant_id) DO UPDATE SET
      challenge_digest=excluded.challenge_digest,session_digest=excluded.session_digest,
      consent_at=excluded.consent_at,consent_version=excluded.consent_version,
      verified_at=NULL,token_digest=NULL,encrypted_token=NULL,expires_ym=NULL
    WHERE fiscal_card_enrollments.verified_at IS NULL
      OR fiscal_card_enrollments.expires_ym < to_char(now() AT TIME ZONE 'UTC','YYYYMM')
    RETURNING 1`;
  return attempt ? enrollment(c, nonce) : null;
}

export async function finish(
  user: string,
  session: string,
  nonce: string,
  params: URLSearchParams,
) {
  if (!/^[a-f0-9]{64}$/.test(nonce)) return false;
  const c = config();
  const result = verifiedToken(params, c);
  if (!result) return false;
  const [updated] = await database()`
    UPDATE fiscal_card_enrollments SET verified_at=now(),challenge_digest=NULL,session_digest=NULL,
      encrypted_token=${protect(c, user, result.token)},token_digest=${fingerprint(result.token)},expires_ym=${result.expires}
    WHERE user_id=${user} AND environment=${c.env} AND merchant_id=${c.id}
      AND challenge_digest=${fingerprint(nonce)} AND session_digest=${fingerprint(session)}
      AND verified_at IS NULL AND consent_at > now() - interval '15 minutes'
    RETURNING 1`;
  return Boolean(updated);
}
