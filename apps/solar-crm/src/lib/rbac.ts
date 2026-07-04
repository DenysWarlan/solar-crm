/**
 * Role-based access control — the single source of truth for authorization
 * (AD-5, FR-2, NFR-3).
 *
 * The permission matrix below is the code embodiment of PRD §10. Every Server
 * Action and route handler that mutates state must begin with
 * `requireRole(capability, action)`; there are no inline role checks anywhere
 * else. UI hiding of controls is cosmetic — the server rejects the action
 * regardless of what the client rendered.
 */
import { getCurrentUser, type CurrentUser } from '@/modules/auth/session.service';

export type Role =
  | 'Admin'
  | 'SalesRep'
  | 'OperationsManager'
  | 'WarehouseManager'
  | 'Viewer';

export type Action = 'create' | 'read' | 'update' | 'delete';

export type Capability =
  | 'dashboard'
  | 'clients'
  | 'projects'
  | 'equipment'
  | 'inventory'
  | 'suppliers'
  | 'purchases'
  | 'calendar'
  | 'documents'
  | 'reports'
  | 'settings';

const CRUD: readonly Action[] = ['create', 'read', 'update', 'delete'];
const CRU: readonly Action[] = ['create', 'read', 'update'];
const R: readonly Action[] = ['read'];
const NONE: readonly Action[] = [];

/**
 * PRD §10 permission matrix. `create`/`update`/`delete` on a capability gate the
 * corresponding mutation; row-level scoping (a Sales Rep only touching their own
 * clients/projects) is enforced additionally inside the relevant domain service,
 * not here — this matrix is the coarse capability gate.
 */
const PERMISSION_MATRIX: Record<Capability, Record<Role, readonly Action[]>> = {
  dashboard: { Admin: R, SalesRep: R, OperationsManager: R, WarehouseManager: R, Viewer: R },
  clients: { Admin: CRUD, SalesRep: CRUD, OperationsManager: R, WarehouseManager: R, Viewer: R },
  projects: { Admin: CRUD, SalesRep: CRU, OperationsManager: CRUD, WarehouseManager: R, Viewer: R },
  equipment: { Admin: CRUD, SalesRep: R, OperationsManager: R, WarehouseManager: CRUD, Viewer: R },
  inventory: { Admin: CRUD, SalesRep: R, OperationsManager: R, WarehouseManager: CRUD, Viewer: R },
  suppliers: { Admin: CRUD, SalesRep: R, OperationsManager: R, WarehouseManager: CRUD, Viewer: R },
  purchases: { Admin: CRUD, SalesRep: R, OperationsManager: R, WarehouseManager: CRUD, Viewer: R },
  calendar: { Admin: CRUD, SalesRep: R, OperationsManager: CRUD, WarehouseManager: R, Viewer: R },
  documents: { Admin: CRUD, SalesRep: CRU, OperationsManager: CRUD, WarehouseManager: R, Viewer: R },
  reports: { Admin: R, SalesRep: R, OperationsManager: R, WarehouseManager: R, Viewer: R },
  settings: { Admin: CRUD, SalesRep: NONE, OperationsManager: NONE, WarehouseManager: NONE, Viewer: NONE },
};

/**
 * Pure matrix lookup. Safe to call from UI (Server Components) to decide whether
 * to render a control — but rendering is the *only* thing this may decide; never
 * rely on it as the authorization boundary. That is `requireRole`'s job.
 */
export function can(role: Role, capability: Capability, action: Action): boolean {
  return PERMISSION_MATRIX[capability][role].includes(action);
}

/**
 * Thrown by `requireRole` when the request is not permitted. Carries 403
 * semantics; callers that want a graceful message may catch it, otherwise it
 * propagates as a server error (never a silent success).
 */
export class AuthorizationError extends Error {
  readonly status = 403;

  constructor(readonly reason: 'unauthenticated' | 'forbidden') {
    super(reason === 'unauthenticated' ? 'Not authenticated' : 'Forbidden');
    this.name = 'AuthorizationError';
  }
}

/**
 * The authorization guard — the mandatory first line of every mutating Server
 * Action / route handler (AD-5).
 *
 * It re-reads the caller from the database on every invocation (via
 * `getCurrentUser`, AD-11), so a role change or deactivation takes effect on the
 * user's very next request — nothing about role or active-status is trusted from
 * the session token. Returns the validated user on success; throws
 * `AuthorizationError` otherwise.
 */
export async function requireRole(
  capability: Capability,
  action: Action
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthorizationError('unauthenticated');
  }
  if (!can(user.role, capability, action)) {
    throw new AuthorizationError('forbidden');
  }
  return user;
}
