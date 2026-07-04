'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { deleteEquipmentAction, unarchiveEquipmentAction } from '../actions';

/**
 * Detail-page controls for an equipment model (FR-12, FR-28). Edit routes to the
 * edit page; Delete asks the server to hard-delete when unreferenced or archive
 * when in use; Unarchive restores an archived model. Which buttons show is gated
 * by the caller's RBAC flags.
 */
export function EquipmentActions({
  id,
  archived,
  canEdit,
  canDelete,
}: {
  id: string;
  archived: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onUnarchive() {
    setError(null);
    startTransition(async () => {
      const res = await unarchiveEquipmentAction(id);
      if (!res.ok) setError(res.error ?? 'Could not unarchive.');
      else router.refresh();
    });
  }

  function onDeleteOrArchive() {
    if (
      !window.confirm(
        'Delete this model? If it has stock or references it will be archived instead.',
      )
    )
      return;
    setError(null);
    startTransition(async () => {
      const res = await deleteEquipmentAction(id);
      if (!res.ok) {
        setError(res.error ?? 'Could not delete.');
        return;
      }
      if (res.action === 'delete') router.push('/equipment');
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        {canEdit && !archived ? (
          <Button variant="outline" size="sm" asChild>
            <a href={`/equipment/${id}/edit`}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </a>
          </Button>
        ) : null}
        {archived && canEdit ? (
          <Button variant="outline" size="sm" onClick={onUnarchive} disabled={isPending}>
            <ArchiveRestore className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Unarchive
          </Button>
        ) : null}
        {!archived && canDelete ? (
          <Button variant="outline" size="sm" onClick={onDeleteOrArchive} disabled={isPending}>
            <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
