import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_BUILDINGS, DEMO_RESIDENT, DEMO_UNITS } from "./demo";

export const accessSearch = z.object({ codigo: z.string().max(100).optional() });
export const normalizeCode = (value: string) => value.replace(/[\s-]/g, "").toUpperCase();
export const displayCode = (value: string) =>
  normalizeCode(value)
    .match(/.{1,4}/g)
    ?.join("-") ?? "";
export const parseUnits = (value: string) => [
  ...new Set(
    value
      .split(/[\n,;]+/)
      .map((v) => v.trim().toUpperCase())
      .filter(Boolean),
  ),
];
export const invitationLink = (code: string) =>
  `${window.location.origin}/unirse?codigo=${encodeURIComponent(normalizeCode(code))}`;
export const authDestination = (code?: string) =>
  code ? `/unirse?codigo=${encodeURIComponent(normalizeCode(code))}` : "/inicio";

const tenancy = z.enum(["propietario", "inquilino"]);
const membershipSchema = z.object({
  unit_id: z.string(),
  unit_label: z.string(),
  building_id: z.string(),
  building_name: z.string(),
  tenancy,
});
const previewSchema = z.object({
  building_id: z.string(),
  name: z.string(),
  address: z.string(),
  unit_id: z.string(),
  unit_label: z.string(),
  tenancy,
  already_joined: z.boolean().nullish().transform(Boolean),
});
const invitationSchema = z.object({
  id: z.string(),
  building_id: z.string(),
  unit_id: z.string(),
  unit_label: z.string(),
  tenancy,
  code: z.string(),
  expires_at: z.string(),
  redeemed_at: z.string().nullable(),
  revoked_at: z.string().nullable(),
});
export type UnitInvitation = z.infer<typeof invitationSchema>;
export type InvitationPreview = z.infer<typeof previewSchema>;
const demoSchema = z.object({
  buildings: z.array(
    z.object({ id: z.string(), name: z.string(), address: z.string(), units_count: z.number() }),
  ),
  units: z.array(z.object({ id: z.string(), label: z.string(), building_id: z.string() })),
  invitations: z.array(invitationSchema),
  memberships: z.array(membershipSchema),
});
const DEMO_ACCESS_KEY = "nexa.demoAccess.v1";
export function getDemoAccess() {
  const initial = {
    buildings: [...DEMO_BUILDINGS],
    units: [...DEMO_UNITS],
    invitations: [] as UnitInvitation[],
    memberships: [DEMO_RESIDENT.membership],
  };
  if (typeof window === "undefined") return initial;
  try {
    return demoSchema.parse(JSON.parse(localStorage.getItem(DEMO_ACCESS_KEY) ?? "null"));
  } catch {
    return initial;
  }
}
function saveDemoAccess(state: z.infer<typeof demoSchema>) {
  localStorage.setItem(DEMO_ACCESS_KEY, JSON.stringify(state));
}
export function accessError(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "No pudimos completar la operación. Volvé a intentarlo.";
  if (/schema cache|does not exist|permission denied/i.test(message))
    return "No pudimos habilitar esta operación. Contactá a la administración.";
  return message;
}
export async function createBuilding(
  name: string,
  address: string,
  units: string[],
  demo: boolean,
) {
  if (demo) {
    const state = getDemoAccess();
    const id = crypto.randomUUID();
    state.buildings.push({
      id,
      name: name.trim(),
      address: address.trim(),
      units_count: units.length,
    });
    state.units.push(
      ...units.map((label) => ({ id: crypto.randomUUID(), label, building_id: id })),
    );
    saveDemoAccess(state);
    return id;
  }
  const { data, error } = await supabase.rpc("create_building_with_units", {
    _name: name.trim(),
    _address: address.trim(),
    _units: units,
  });
  if (error) throw error;
  return z.object({ building_id: z.string() }).parse(data).building_id;
}
export async function listInvitations(demo: boolean) {
  if (demo) return getDemoAccess().invitations;
  const { data, error } = await supabase.rpc("admin_unit_invitations");
  if (error) throw error;
  return z.array(invitationSchema).parse(data);
}
export async function createInvitation(
  unitId: string,
  role: z.infer<typeof tenancy>,
  demo: boolean,
) {
  if (demo) {
    const state = getDemoAccess();
    const unit = state.units.find((u) => u.id === unitId);
    if (!unit) throw new Error("Elegí una unidad válida.");
    const invite: UnitInvitation = {
      id: crypto.randomUUID(),
      unit_id: unit.id,
      unit_label: unit.label,
      building_id: unit.building_id,
      tenancy: role,
      code: crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
      expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      redeemed_at: null,
      revoked_at: null,
    };
    state.invitations.unshift(invite);
    saveDemoAccess(state);
    return invite;
  }
  const { data, error } = await supabase.rpc("create_unit_invitation", {
    _unit_id: unitId,
    _tenancy: role,
  });
  if (error) throw error;
  return z.object({ id: z.string(), code: z.string(), expires_at: z.string() }).parse(data);
}
export async function revokeInvitation(id: string, demo: boolean) {
  if (demo) {
    const state = getDemoAccess();
    const invite = state.invitations.find((i) => i.id === id);
    if (invite && !invite.redeemed_at) invite.revoked_at = new Date().toISOString();
    saveDemoAccess(state);
    return;
  }
  const { error } = await supabase.rpc("revoke_unit_invitation", { _invitation_id: id });
  if (error) throw error;
}
export async function inspectInvitation(code: string, demo: boolean): Promise<InvitationPreview> {
  if (demo) {
    const state = getDemoAccess();
    const invite = state.invitations.find((i) => i.code === normalizeCode(code));
    if (
      !invite ||
      invite.revoked_at ||
      (!invite.redeemed_at && new Date(invite.expires_at).getTime() <= Date.now())
    )
      throw new Error("La invitación no es válida o venció. Pedile una nueva a la administración.");
    const building = state.buildings.find((b) => b.id === invite.building_id)!;
    return {
      building_id: building.id,
      name: building.name,
      address: building.address,
      unit_id: invite.unit_id,
      unit_label: invite.unit_label,
      tenancy: invite.tenancy,
      already_joined: !!invite.redeemed_at,
    };
  }
  const { data, error } = await supabase.rpc("inspect_unit_invitation", {
    _code: normalizeCode(code),
  });
  if (error) throw error;
  return previewSchema.parse(data);
}
export async function acceptInvitation(code: string, demo: boolean) {
  if (demo) {
    const info = await inspectInvitation(code, true);
    const state = getDemoAccess();
    const invite = state.invitations.find((i) => i.code === normalizeCode(code))!;
    const membership = {
      unit_id: info.unit_id,
      unit_label: info.unit_label,
      building_id: info.building_id,
      building_name: info.name,
      tenancy: info.tenancy,
    };
    if (!invite.redeemed_at) {
      state.memberships = state.memberships.filter((m) => m.unit_id !== info.unit_id);
      state.memberships.push(membership);
      invite.redeemed_at = new Date().toISOString();
      saveDemoAccess(state);
    }
    return membership;
  }
  const { data, error } = await supabase.rpc("accept_unit_invitation", {
    _code: normalizeCode(code),
  });
  if (error) throw error;
  return membershipSchema.parse(data);
}
