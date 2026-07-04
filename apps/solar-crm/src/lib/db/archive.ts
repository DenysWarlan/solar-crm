/**
 * Cross-cutting archive-over-delete helpers (AD-10, FR-28).
 *
 * The single shared piece that keeps archive semantics identical across every
 * archivable entity (Client, Supplier, Equipment). Per-domain services in
 * `src/modules/<domain>` compose these; the UI layer never touches them
 * directly (AD-2 boundary).
 *
 * Two concerns live here:
 *  - `archiveWhere` — the list/picker filter: archived rows are hidden unless a
 *    caller explicitly opts in with the "Include archived" toggle.
 *  - `decideDelete` — the pure delete-vs-archive decision from reference counts:
 *    if anything references the record it must be archived, never hard-deleted,
 *    which is what keeps foreign keys from dangling. Prisma `onDelete: Restrict`
 *    on the referencing relations backs this at the database level.
 */

/** Prisma `where` fragment that hides archived rows unless opted in. */
export function archiveWhere(includeArchived = false): { archivedAt: null } | Record<string, never> {
  return includeArchived ? {} : { archivedAt: null };
}

export interface DeleteDecision {
  /** `delete` when unreferenced; `archive` when any reference exists. */
  action: 'delete' | 'archive';
  /** Names of the reference kinds that force archiving (empty for `delete`). */
  blockingRefs: string[];
}

/**
 * Decide whether a record may be hard-deleted or must be archived, from a map
 * of reference-kind -> count. Any positive count forces `archive`. Pure and
 * Prisma-free so it is trivially testable; callers supply the counts they
 * gathered inside their transaction.
 */
export function decideDelete(referenceCounts: Record<string, number>): DeleteDecision {
  const blockingRefs = Object.entries(referenceCounts)
    .filter(([, count]) => count > 0)
    .map(([kind]) => kind);

  return {
    action: blockingRefs.length > 0 ? 'archive' : 'delete',
    blockingRefs,
  };
}
