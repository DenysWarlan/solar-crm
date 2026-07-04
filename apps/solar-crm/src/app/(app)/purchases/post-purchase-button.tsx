'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { postPurchaseAction } from './actions';

/**
 * Post-to-inventory control for a Draft purchase (FR-18). Confirms, then calls the
 * idempotent server action; disabled while pending so a double-click cannot fire a
 * second post (the service is also row-locked, so a race is a safe no-op regardless).
 */
export function PostPurchaseButton({ purchaseId }: { purchaseId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onPost() {
    if (!window.confirm('Post this purchase into inventory? Stock will rise and the purchase becomes read-only.')) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await postPurchaseAction(purchaseId);
      if (!res.ok) {
        setError(res.error ?? 'Could not post purchase.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button onClick={onPost} disabled={isPending}>
        <PackageCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {isPending ? 'Posting…' : 'Post to inventory'}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
