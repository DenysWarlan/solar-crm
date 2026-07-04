'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown, Pencil, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClientFormSheet } from './client-form-sheet';
import { getClientForEditAction } from './actions';

export interface ClientRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  archivedAt: Date | string | null;
  createdAt: Date | string;
}

const SORTABLE = new Set(['name', 'email', 'createdAt']);

function formatDate(value: Date | string): string {
  return new Date(value).toISOString().slice(0, 10);
}

/**
 * Client list table (FR-4, UX-DR3). Rendering only — all sorting, searching and
 * pagination are performed server-side; every control just rewrites the URL
 * search params and lets the server component re-query. TanStack Table is used
 * in manual mode so it never re-sorts or re-paginates the already-sliced page.
 */
export function ClientsTable({
  rows,
  total,
  page,
  pageCount,
  pageSize,
  sort,
  dir,
  q,
  includeArchived,
  canEdit,
}: {
  rows: ClientRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  sort: string;
  dir: 'asc' | 'desc';
  q: string;
  includeArchived: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const pushParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      const query = next.toString();
      startTransition(() => {
        router.push(query ? `${pathname}?${query}` : pathname);
      });
    },
    [pathname, router, searchParams],
  );

  // Debounced search: reset to page 1 whenever the term changes.
  const [term, setTerm] = useState(q);
  const firstRender = useRef(true);
  useEffect(() => {
    setTerm(q);
  }, [q]);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const id = setTimeout(() => {
      if (term !== q) pushParams({ q: term.trim() || null, page: null });
    }, 300);
    return () => clearTimeout(id);
  }, [term, q, pushParams]);

  const toggleSort = useCallback(
    (column: string) => {
      if (!SORTABLE.has(column)) return;
      const nextDir = sort === column && dir === 'asc' ? 'desc' : 'asc';
      pushParams({ sort: column, dir: nextDir, page: null });
    },
    [sort, dir, pushParams],
  );

  const columns: ColumnDef<ClientRow>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <Link
          href={`/clients/${row.original.id}`}
          className="font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {row.original.name}
        </Link>
      ),
    },
    {
      accessorKey: 'email',
      header: 'Email',
      cell: ({ row }) => row.original.email ?? <span className="text-muted-foreground">—</span>,
    },
    {
      accessorKey: 'phone',
      header: 'Phone',
      cell: ({ row }) => row.original.phone ?? <span className="text-muted-foreground">—</span>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) =>
        row.original.archivedAt ? (
          <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
            Archived
          </span>
        ) : null,
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {formatDate(row.original.createdAt)}
        </span>
      ),
    },
    ...(canEdit
      ? [
          {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => (
              <div className="flex justify-end">
                <ClientFormSheet
                  mode="edit"
                  initial={{
                    id: row.original.id,
                    name: row.original.name,
                    email: row.original.email ?? '',
                    phone: row.original.phone ?? '',
                    addresses: [],
                  }}
                  loadInitial={() => getClientForEditAction(row.original.id)}
                >
                  <Button variant="ghost" size="sm">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Edit {row.original.name}</span>
                  </Button>
                </ClientFormSheet>
              </div>
            ),
          } satisfies ColumnDef<ClientRow>,
        ]
      : []),
  ];

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    pageCount,
  });

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[16rem]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search clients by name, email, or phone"
            placeholder="Search name, email, phone…"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => pushParams({ archived: e.target.checked ? '1' : null, page: null })}
            className="h-4 w-4 rounded border-input accent-primary"
          />
          Include archived
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border border-border" aria-busy={isPending}>
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const columnId = header.column.id;
                    const sortable = SORTABLE.has(columnId);
                    const active = sort === columnId;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                        className="border-b border-border px-4 py-2.5 text-left font-medium text-muted-foreground"
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(columnId)}
                            className="inline-flex items-center gap-1.5 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {active ? (
                              dir === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="h-24 px-4 text-center text-muted-foreground"
                  >
                    No clients match your filters. Try a different search
                    {includeArchived ? '.' : ' or include archived.'}
                  </td>
                </tr>
              ) : null}
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="h-11 border-b border-border last:border-0 hover:bg-muted/50"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p aria-live="polite">
          {total === 0 ? 'No results' : `${from}–${to} of ${total}`}
        </p>
        <div className="flex items-center gap-2">
          <span>
            Page {page} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isPending}
            onClick={() => pushParams({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pageCount || isPending}
            onClick={() => pushParams({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
