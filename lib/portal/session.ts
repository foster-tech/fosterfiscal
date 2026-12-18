import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { database } from "@/lib/database";

export type PortalRole = "owner" | "admin" | "member";

type MembershipRow = {
  membership_id: string;
  tenant_id: string;
  role: PortalRole;
  slug: string;
  issuer_rnc: string;
  legal_name: string;
  address: string;
  additional_information: string | null;
};

export type PortalContext = {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
  sessionId: string;
  membership: {
    id: string;
    role: PortalRole;
  };
  tenant: {
    id: string;
    slug: string;
    rnc: string;
    legalName: string;
    address: string;
    additionalInformation?: string;
  };
};

async function membershipForUser(userId: string): Promise<MembershipRow | null> {
  const rows = await database()<MembershipRow[]>`
    SELECT
      membership.id AS membership_id,
      membership.tenant_id,
      membership.role,
      tenant.slug,
      tenant.issuer_rnc,
      tenant.legal_name,
      tenant.address,
      tenant.additional_information
    FROM fiscal_user_memberships AS membership
    JOIN fiscal_tenants AS tenant ON tenant.id = membership.tenant_id
    WHERE membership.user_id = ${userId}
      AND tenant.active = true
    ORDER BY membership.created_at
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export async function getPortalContext(
  requestHeaders?: Headers,
): Promise<{ session: Awaited<ReturnType<typeof auth.api.getSession>>; portal: PortalContext | null }> {
  const resolvedHeaders = requestHeaders ?? await headers();
  const session = await auth.api.getSession({ headers: resolvedHeaders });
  if (!session) return { session: null, portal: null };
  const membership = await membershipForUser(session.user.id);
  if (!membership) return { session, portal: null };
  return {
    session,
    portal: {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      },
      sessionId: session.session.id,
      membership: {
        id: membership.membership_id,
        role: membership.role,
      },
      tenant: {
        id: membership.tenant_id,
        slug: membership.slug,
        rnc: membership.issuer_rnc,
        legalName: membership.legal_name,
        address: membership.address,
        additionalInformation: membership.additional_information ?? undefined,
      },
    },
  };
}

export async function requirePortalContext(): Promise<PortalContext> {
  const { session, portal } = await getPortalContext();
  if (!session) redirect("/login");
  if (!portal) redirect("/registro/empresa");
  return portal;
}

export function canManagePortal(context: PortalContext): boolean {
  return context.membership.role === "owner" || context.membership.role === "admin";
}
