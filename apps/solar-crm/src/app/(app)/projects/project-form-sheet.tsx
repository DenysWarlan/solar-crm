'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { projectCreateSchema, type ProjectCreateInput } from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { createProjectAction, getClientAddressesAction } from './actions';
import type { AddressOption } from '@/modules/projects/project.service';

export interface ClientOption {
  id: string;
  name: string;
}

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function addressLabel(a: AddressOption): string {
  const head = a.label ? `${a.label} — ` : '';
  return `${head}${a.line1}, ${a.city}`;
}

/**
 * Create Project Sheet (FR-10, AD-6). Client selector → address picker that
 * shows only that client's active addresses → capacity. Status is fixed to
 * "New Lead". The binding is immutable, so this form is create-only.
 */
export function ProjectFormSheet({
  clients,
  children,
}: {
  clients: ClientOption[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<AddressOption[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);

  const form = useForm<ProjectCreateInput>({
    resolver: zodResolver(projectCreateSchema) as never,
    defaultValues: { clientId: '', installationAddressId: '', capacityKw: '' },
    mode: 'onBlur',
  });

  const clientId = form.watch('clientId');

  // Reset on open.
  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setAddresses([]);
    form.reset({ clientId: '', installationAddressId: '', capacityKw: '' });
  }, [open]);

  // Load the chosen client's active addresses; clear any stale address choice.
  useEffect(() => {
    if (!open) return;
    form.setValue('installationAddressId', '');
    if (!clientId) {
      setAddresses([]);
      return;
    }
    let cancelled = false;
    setAddressesLoading(true);
    getClientAddressesAction(clientId)
      .then((rows) => {
        if (!cancelled) setAddresses(rows);
      })
      .finally(() => {
        if (!cancelled) setAddressesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId, open]);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await createProjectAction(values);
      if (!res.ok) {
        setServerError(res.error ?? 'Something went wrong.');
        if (res.fieldErrors) {
          for (const [key, message] of Object.entries(res.fieldErrors)) {
            form.setError(key as never, { message });
          }
        }
        return;
      }
      setOpen(false);
      router.refresh();
    });
  });

  const errors = form.formState.errors;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent className="overflow-hidden">
        <SheetHeader>
          <SheetTitle>New project</SheetTitle>
          <SheetDescription>
            Bind the project to a client and one of their installation addresses.
            This binding is permanent.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
            {serverError ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="project-client">Client</Label>
              <select
                id="project-client"
                className={cn(selectClass)}
                aria-invalid={!!errors.clientId}
                {...form.register('clientId')}
              >
                <option value="">Select a client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.clientId ? (
                <p className="text-xs text-destructive">{errors.clientId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-address">Installation address</Label>
              <select
                id="project-address"
                className={cn(selectClass)}
                disabled={!clientId || addressesLoading}
                aria-invalid={!!errors.installationAddressId}
                {...form.register('installationAddressId')}
              >
                <option value="">
                  {!clientId
                    ? 'Select a client first'
                    : addressesLoading
                      ? 'Loading addresses…'
                      : addresses.length === 0
                        ? 'No active addresses for this client'
                        : 'Select an address…'}
                </option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {addressLabel(a)}
                  </option>
                ))}
              </select>
              {errors.installationAddressId ? (
                <p className="text-xs text-destructive">{errors.installationAddressId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-capacity">Capacity (kW)</Label>
              <Input
                id="project-capacity"
                inputMode="decimal"
                placeholder="e.g. 8.50"
                aria-invalid={!!errors.capacityKw}
                {...form.register('capacityKw')}
              />
              {errors.capacityKw ? (
                <p className="text-xs text-destructive">{errors.capacityKw.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Initial status</Label>
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                New Lead
              </p>
            </div>
          </div>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Creating…' : 'Create project'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
