/**
 * Phase 25: who may do what inside a school organization.
 *
 * Three roles, deliberately few:
 *  - owner:   everything, including deleting the organization and naming other owners.
 *  - admin:   runs the school: invites, removes teachers, changes settings and sees the overview.
 *  - teacher: teaches; shares the school's Lumina memory and AI allowance.
 *
 * The overview an admin sees holds counts only (teachers, classrooms, lessons this month), never a
 * student's name or answers: those stay with the teacher who taught them.
 */

export type OrgRole = 'owner' | 'admin' | 'teacher';
export const ORG_ROLES: OrgRole[] = ['owner', 'admin', 'teacher'];

export type OrgAction =
  | 'view_overview'
  | 'invite'
  | 'rotate_invite'
  | 'change_role'
  | 'make_owner'
  | 'remove_member'
  | 'change_settings'
  | 'delete_org';

const RANK: Record<OrgRole, number> = { teacher: 1, admin: 2, owner: 3 };

const NEEDS: Record<OrgAction, OrgRole> = {
  view_overview: 'admin',
  invite: 'admin',
  rotate_invite: 'admin',
  change_role: 'admin',
  make_owner: 'owner',
  remove_member: 'admin',
  change_settings: 'admin',
  delete_org: 'owner',
};

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === 'string' && (ORG_ROLES as string[]).includes(value);
}

export function can(role: OrgRole | null | undefined, action: OrgAction): boolean {
  if (!role) return false;
  return RANK[role] >= RANK[NEEDS[action]];
}

/**
 * May `actor` change `target`'s role to `next`? Admins manage teachers and other admins but never
 * owners, and only an owner can make (or unmake) an owner.
 */
export function canChangeRole(actor: OrgRole, target: OrgRole, next: OrgRole): boolean {
  if (!can(actor, 'change_role')) return false;
  if ((target === 'owner' || next === 'owner') && !can(actor, 'make_owner')) return false;
  return true;
}

/** May `actor` remove a member with role `target`? (Anyone may leave by themselves.) */
export function canRemove(actor: OrgRole, target: OrgRole, self: boolean): boolean {
  if (self) return true;
  if (!can(actor, 'remove_member')) return false;
  return target !== 'owner' || actor === 'owner';
}

export interface OrgSettings {
  /**
   * Days after a classroom's last activity before its lesson record (transcript, snapshots, student
   * board copies) is cleared and student names are replaced. 0 keeps everything.
   */
  retentionDays: number;
  /** Teachers share one Lumina memory for the school. */
  sharedMemory: boolean;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = { retentionDays: 0, sharedMemory: true };
export const RETENTION_CHOICES = [0, 30, 90, 180, 365];

export function normalizeOrgSettings(raw: unknown, base: OrgSettings = DEFAULT_ORG_SETTINGS): OrgSettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof OrgSettings, unknown>>;
  const days = Number(src.retentionDays);
  return {
    retentionDays:
      src.retentionDays === undefined ? base.retentionDays : Number.isFinite(days) ? Math.max(0, Math.min(3650, Math.round(days))) : base.retentionDays,
    sharedMemory: typeof src.sharedMemory === 'boolean' ? src.sharedMemory : base.sharedMemory,
  };
}

export interface OrgMemberView {
  userId: string;
  name: string;
  email: string;
  role: OrgRole;
  joinedAt: number;
}

export interface OrgView {
  id: string;
  name: string;
  role: OrgRole;
  /** Only for admins and owners. */
  inviteCode?: string;
  settings: OrgSettings;
  members: OrgMemberView[];
  createdAt: number;
}

export interface OrgOverview {
  teachers: number;
  admins: number;
  classrooms: number;
  activeClassroomsLast30Days: number;
  lessonsLast30Days: number;
}
