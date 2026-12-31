"use server";

import { getPortalContext } from "@/lib/portal/session";
import { start } from "@/lib/billing/cards";

export async function enroll(consent: boolean) {
  if (consent !== true) return null;
  const { session, portal } = await getPortalContext();
  if (!session || portal) return null;
  return start(session.user.id, session.session.id);
}
