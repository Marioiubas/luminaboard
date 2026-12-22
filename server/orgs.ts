/**
 * Phase 25: school organizations, their members and settings.
 *
 * Tables live in the main SQLite file (so they are copied to the cloud like everything else):
 *   orgs(id, name, invite_code, owner_user_id, settings_json, created_at)
 *   org_members(org_id, user_id, role, joined_at)
 *
 * A teacher belongs to at most one organization. Joining is by invite code (a secret an admin
 * shares and can rotate), so nobody joins a school by guessing its name or email domain.
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  canChangeRole,
  canRemove,
  can,
  DEFAULT_ORG_SETTINGS,
  isOrgRole,
  normalizeOrgSettings,
  type OrgMemberView,
  type OrgRole,
  type OrgSettings,
  type OrgView,
} from '../shared/orgPermissions';

export const ORG_SCHEMA = `
  CREATE TABLE IF NOT EXISTS orgs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    owner_user_id TEXT NOT NULL,
    settings_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS org_members (
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (org_id, user_id)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_org_members_user ON org_members(user_id);
`;

export interface OrgRow {
  id: string;
  name: string;
  inviteCode: string;
  ownerUserId: string;
  settings: OrgSettings;
  createdAt: number;
}

export interface Membership {
  org: OrgRow;
  role: OrgRole;
}

type UserInfo = { id: string; name: string; email: string } | undefined;

export class OrgError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Ten characters from an alphabet without look-alikes (no 0/O, 1/I/L). */
export function newInviteCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

export function cleanOrgName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
}

export class OrgStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly findUser: (id: string) => UserInfo = () => undefined,
    private readonly now: () => number = Date.now
  ) {
    db.exec(ORG_SCHEMA);
  }

  /** Runs several writes as one: a failure half-way leaves nothing behind. */
  private atomically(fn: () => void): void {
    this.db.exec('SAVEPOINT org_write');
    try {
      fn();
      this.db.exec('RELEASE org_write');
    } catch (err) {
      this.db.exec('ROLLBACK TO org_write');
      this.db.exec('RELEASE org_write');
      throw err;
    }
  }

  private rowToOrg(row: Record<string, unknown> | undefined): OrgRow | null {
    if (!row) return null;
    let settings: OrgSettings = DEFAULT_ORG_SETTINGS;
    try {
      settings = normalizeOrgSettings(JSON.parse(String(row.settings_json || '{}')));
    } catch {
      // keep defaults
    }
    return {
      id: String(row.id),
      name: String(row.name),
      inviteCode: String(row.invite_code),
      ownerUserId: String(row.owner_user_id),
      settings,
      createdAt: Number(row.created_at),
    };
  }

  getOrg(id: string): OrgRow | null {
    return this.rowToOrg(this.db.prepare('SELECT * FROM orgs WHERE id = ?').get(id) as Record<string, unknown> | undefined);
  }

  membershipFor(userId: string | null | undefined): Membership | null {
    if (!userId) return null;
    const m = this.db.prepare('SELECT org_id, role FROM org_members WHERE user_id = ?').get(userId) as
      | { org_id: string; role: string }
      | undefined;
    if (!m || !isOrgRole(m.role)) return null;
    const org = this.getOrg(m.org_id);
    return org ? { org, role: m.role } : null;
  }

  listOrgs(): OrgRow[] {
    return (this.db.prepare('SELECT * FROM orgs').all() as Record<string, unknown>[])
      .map((r) => this.rowToOrg(r))
      .filter((o): o is OrgRow => Boolean(o));
  }

  members(orgId: string): Array<{ userId: string; role: OrgRole; joinedAt: number }> {
    return (this.db.prepare('SELECT user_id, role, joined_at FROM org_members WHERE org_id = ? ORDER BY joined_at').all(orgId) as Array<{
      user_id: string;
      role: string;
      joined_at: number;
    }>)
      .filter((r) => isOrgRole(r.role))
      .map((r) => ({ userId: r.user_id, role: r.role as OrgRole, joinedAt: r.joined_at }));
  }

  create(userId: string, name: unknown): Membership {
    const clean = cleanOrgName(name);
    if (clean.length < 2) throw new OrgError(400, 'Give the school a name.');
    if (this.membershipFor(userId)) throw new OrgError(409, 'You already belong to a school. Leave it first.');
    const id = `org_${crypto.randomBytes(8).toString('hex')}`;
    const at = this.now();
    this.atomically(() => {
      this.db
        .prepare('INSERT INTO orgs (id, name, invite_code, owner_user_id, settings_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, clean, newInviteCode(), userId, JSON.stringify(DEFAULT_ORG_SETTINGS), at);
      this.db.prepare('INSERT INTO org_members (org_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(id, userId, 'owner', at);
    });
    return this.membershipFor(userId)!;
  }

  join(userId: string, inviteCode: unknown): Membership {
    const code = typeof inviteCode === 'string' ? inviteCode.replace(/[\s-]/g, '').toUpperCase() : '';
    if (!code) throw new OrgError(400, 'Type the invite code.');
    const row = this.db.prepare('SELECT * FROM orgs WHERE invite_code = ?').get(code) as Record<string, unknown> | undefined;
    const org = this.rowToOrg(row);
    if (!org) throw new OrgError(404, 'That invite code is not valid. Ask your school admin for a new one.');
    const current = this.membershipFor(userId);
    if (current?.org.id === org.id) return current;
    if (current) throw new OrgError(409, 'You already belong to a school. Leave it first.');
    this.db.prepare('INSERT INTO org_members (org_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(org.id, userId, 'teacher', this.now());
    return this.membershipFor(userId)!;
  }

  private requireRole(orgId: string, actorId: string): OrgRole {
    const m = this.membershipFor(actorId);
    if (!m || m.org.id !== orgId) throw new OrgError(403, 'You are not a member of this school.');
    return m.role;
  }

  private ownerCount(orgId: string): number {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM org_members WHERE org_id = ? AND role = 'owner'").get(orgId) as { n: number };
    return Number(row.n);
  }

  setRole(orgId: string, actorId: string, targetId: string, next: unknown): void {
    if (!isOrgRole(next)) throw new OrgError(400, 'Choose owner, admin or teacher.');
    const actor = this.requireRole(orgId, actorId);
    const target = this.membershipFor(targetId);
    if (!target || target.org.id !== orgId) throw new OrgError(404, 'That person is not in this school.');
    if (!canChangeRole(actor, target.role, next)) throw new OrgError(403, 'Your role cannot make that change.');
    if (target.role === 'owner' && next !== 'owner' && this.ownerCount(orgId) <= 1) {
      throw new OrgError(409, 'A school needs at least one owner. Make someone else owner first.');
    }
    this.db.prepare('UPDATE org_members SET role = ? WHERE org_id = ? AND user_id = ?').run(next, orgId, targetId);
  }

  remove(orgId: string, actorId: string, targetId: string): void {
    const actor = this.requireRole(orgId, actorId);
    const target = this.membershipFor(targetId);
    if (!target || target.org.id !== orgId) throw new OrgError(404, 'That person is not in this school.');
    if (!canRemove(actor, target.role, actorId === targetId)) throw new OrgError(403, 'Your role cannot remove that person.');
    const others = this.members(orgId).filter((m) => m.userId !== targetId);
    if (target.role === 'owner' && this.ownerCount(orgId) <= 1 && others.length > 0) {
      throw new OrgError(409, 'A school needs at least one owner. Make someone else owner first.');
    }
    this.atomically(() => {
      this.db.prepare('DELETE FROM org_members WHERE org_id = ? AND user_id = ?').run(orgId, targetId);
      // The last person out closes the school.
      if (!others.length) this.db.prepare('DELETE FROM orgs WHERE id = ?').run(orgId);
    });
  }

  rotateInvite(orgId: string, actorId: string): string {
    if (!can(this.requireRole(orgId, actorId), 'rotate_invite')) throw new OrgError(403, 'Only admins can change the invite code.');
    const code = newInviteCode();
    this.db.prepare('UPDATE orgs SET invite_code = ? WHERE id = ?').run(code, orgId);
    return code;
  }

  updateSettings(orgId: string, actorId: string, patch: unknown): OrgSettings {
    if (!can(this.requireRole(orgId, actorId), 'change_settings')) throw new OrgError(403, 'Only admins can change school settings.');
    const org = this.getOrg(orgId)!;
    const next = normalizeOrgSettings(patch, org.settings);
    this.db.prepare('UPDATE orgs SET settings_json = ? WHERE id = ?').run(JSON.stringify(next), orgId);
    return next;
  }

  rename(orgId: string, actorId: string, name: unknown): void {
    if (!can(this.requireRole(orgId, actorId), 'change_settings')) throw new OrgError(403, 'Only admins can rename the school.');
    const clean = cleanOrgName(name);
    if (clean.length < 2) throw new OrgError(400, 'Give the school a name.');
    this.db.prepare('UPDATE orgs SET name = ? WHERE id = ?').run(clean, orgId);
  }

  /** What a member sees. Invite codes and email addresses only for admins and owners. */
  view(userId: string): OrgView | null {
    const m = this.membershipFor(userId);
    if (!m) return null;
    const admin = can(m.role, 'invite');
    const members: OrgMemberView[] = this.members(m.org.id).map((mem) => {
      const u = this.findUser(mem.userId);
      return {
        userId: mem.userId,
        name: u?.name || 'Former teacher',
        email: admin ? u?.email || '' : '',
        role: mem.role,
        joinedAt: mem.joinedAt,
      };
    });
    return {
      id: m.org.id,
      name: m.org.name,
      role: m.role,
      ...(admin ? { inviteCode: m.org.inviteCode } : {}),
      settings: m.org.settings,
      members,
      createdAt: m.org.createdAt,
    };
  }

  /** Is this user the only owner of a school that still has other members? */
  blocksAccountDeletion(userId: string): boolean {
    const m = this.membershipFor(userId);
    if (!m || m.role !== 'owner') return false;
    return this.ownerCount(m.org.id) <= 1 && this.members(m.org.id).length > 1;
  }

  /** Account deletion: leave the school (closing it if empty). */
  forget(userId: string): void {
    const m = this.membershipFor(userId);
    if (!m) return;
    this.atomically(() => {
      this.db.prepare('DELETE FROM org_members WHERE user_id = ?').run(userId);
      if (!this.members(m.org.id).length) this.db.prepare('DELETE FROM orgs WHERE id = ?').run(m.org.id);
    });
  }
}
