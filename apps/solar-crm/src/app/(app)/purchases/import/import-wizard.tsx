'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, MinusCircle, Sparkles, Upload, XCircle } from 'lucide-react';
import { IMPORT_FIELDS, FIELD_LABELS, IMPORT_MAX_BYTES } from '@/lib/excel/columns';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  validateImportAction,
  applyImportAction,
  type ValidateActionResult,
  type ApplyActionResult,
} from './actions';
import type { ApplyResult, DuplicatePolicy, ValidationReport, ValidatedRow } from '@/modules/import/import.service';

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Import wizard — Upload + Validation steps (FR-19, FR-20; Stories 5.1–5.2).
 * Holds the chosen File so a worksheet switch or duplicate-policy change re-runs
 * the server validation against the same bytes. Renders either a structural
 * rejection banner or a row-referenced report: a valid/skipped/invalid summary
 * plus a per-row table where invalid rows are flagged in danger color *and* carry
 * an accessible text reason (UX-DR13 — never color-only). Confirm/apply is 5.3.
 */
export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [sheetName, setSheetName] = useState<string>('');
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('skip');
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Confirm/apply (Story 5.3). The idempotency key is regenerated on every fresh
  // validation, so re-clicking Confirm after a completed apply can't double-post.
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [validRowsOnly, setValidRowsOnly] = useState(false);
  const [applyResult, setApplyResult] = useState<ApplyResult | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [isApplying, startApply] = useTransition();

  function resetApplyState() {
    setApplyResult(null);
    setApplyError(null);
    setValidRowsOnly(false);
    setIdempotencyKey(null);
  }

  function runValidate(nextFile: File, opts: { sheetName?: string; duplicatePolicy: DuplicatePolicy }) {
    const fd = new FormData();
    fd.set('file', nextFile);
    if (opts.sheetName) fd.set('sheetName', opts.sheetName);
    fd.set('duplicatePolicy', opts.duplicatePolicy);
    setError(null);
    resetApplyState();
    startTransition(async () => {
      const res: ValidateActionResult = await validateImportAction(fd);
      if (!res.ok) {
        setReport(null);
        setError(res.error);
        return;
      }
      setReport(res.report);
      setSheetName(res.report.sheetName ?? '');
      setIdempotencyKey(crypto.randomUUID());
    });
  }

  function onConfirm() {
    if (!file || !report || !report.ok || !idempotencyKey) return;
    const fd = new FormData();
    fd.set('file', file);
    if (sheetName) fd.set('sheetName', sheetName);
    fd.set('duplicatePolicy', duplicatePolicy);
    fd.set('idempotencyKey', idempotencyKey);
    fd.set('validRowsOnly', String(validRowsOnly));
    fd.set('expectedImport', String(report.summary.toImport));
    setApplyError(null);
    startApply(async () => {
      const res: ApplyActionResult = await applyImportAction(fd);
      if (!res.ok) {
        setApplyError(res.error);
        return;
      }
      setApplyResult(res.result);
    });
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null;
    setReport(null);
    setError(null);
    setSheetName('');
    resetApplyState();
    // Guard oversized files in the browser before uploading. Beyond mirroring the
    // server's IMPORT_MAX_BYTES gate, this is load-bearing: a >10 MB body is
    // truncated by Next's Server Action / middleware body limits and surfaces an
    // uncaught 500 ("Unexpected end of form") instead of reaching readUpload's
    // graceful rejection. Stopping here keeps the advertised 10 MB cap honest.
    if (chosen && chosen.size > IMPORT_MAX_BYTES) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError('File exceeds the 10 MB limit.');
      return;
    }
    setFile(chosen);
    if (chosen) runValidate(chosen, { duplicatePolicy });
  }

  function onSheetChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    setSheetName(next);
    if (file) runValidate(file, { sheetName: next, duplicatePolicy });
  }

  function onPolicyChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value === 'new' ? 'new' : 'skip';
    setDuplicatePolicy(next);
    if (file) runValidate(file, { sheetName: sheetName || undefined, duplicatePolicy: next });
  }

  const rejected = report != null && !report.ok;

  return (
    <div className="max-w-5xl space-y-6">
      {/* File chooser */}
      <div className="space-y-1.5">
        <Label htmlFor="import-file">Spreadsheet file</Label>
        <input
          ref={fileInputRef}
          id="import-file"
          type="file"
          accept=".xlsx,.xls"
          onChange={onFileChange}
          className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80"
        />
        <p className="text-xs text-muted-foreground">.xlsx or .xls, up to 10 MB and 5,000 rows.</p>
      </div>

      {file ? (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          {file.name}
        </p>
      ) : null}

      {/* Sheet + duplicate policy */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="import-sheet">Worksheet</Label>
          <select
            id="import-sheet"
            className={cn(selectClass)}
            value={sheetName}
            onChange={onSheetChange}
            disabled={!report || (report.sheets?.length ?? 0) === 0 || isPending}
          >
            {report && report.sheets.length > 0 ? (
              report.sheets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))
            ) : (
              <option value="">—</option>
            )}
          </select>
          <p className="text-xs text-muted-foreground">Pick which worksheet to import from.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="import-policy">Duplicate rows</Label>
          <select
            id="import-policy"
            className={cn(selectClass)}
            value={duplicatePolicy}
            onChange={onPolicyChange}
            disabled={isPending}
          >
            <option value="skip">Skip duplicates</option>
            <option value="new">Treat as new</option>
          </select>
          <p className="text-xs text-muted-foreground">How to handle rows that match an existing purchase.</p>
        </div>
      </div>

      {isPending ? (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          <Upload className="h-4 w-4 animate-pulse" aria-hidden="true" />
          Validating rows…
        </p>
      ) : null}

      {/* Structural rejection / action error */}
      {(error || rejected) && !isPending ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">This file can&apos;t be imported</p>
            <p className="mt-0.5">{error ?? report?.error}</p>
          </div>
        </div>
      ) : null}

      {/* Row-referenced validation report */}
      {report && report.ok && !isPending ? <ReportView report={report} /> : null}

      {/* Confirmation & apply (Story 5.3) */}
      {report && report.ok && !isPending ? (
        <ConfirmBar
          report={report}
          validRowsOnly={validRowsOnly}
          onValidRowsOnlyChange={setValidRowsOnly}
          onConfirm={onConfirm}
          isApplying={isApplying}
          applyResult={applyResult}
          applyError={applyError}
        />
      ) : null}
    </div>
  );
}

function ConfirmBar({
  report,
  validRowsOnly,
  onValidRowsOnlyChange,
  onConfirm,
  isApplying,
  applyResult,
  applyError,
}: {
  report: ValidationReport;
  validRowsOnly: boolean;
  onValidRowsOnlyChange: (v: boolean) => void;
  onConfirm: () => void;
  isApplying: boolean;
  applyResult: ApplyResult | null;
  applyError: string | null;
}) {
  const { summary } = report;
  const hasErrors = summary.errors > 0;
  const nothingToImport = summary.toImport === 0;
  const done = applyResult != null;
  const blockedByErrors = hasErrors && !validRowsOnly;
  const confirmDisabled = isApplying || done || nothingToImport || blockedByErrors;

  if (done) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm"
      >
        <p className="inline-flex items-center gap-2 font-medium text-success">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {applyResult.replayed
            ? `Already imported — ${applyResult.imported} imported, ${applyResult.skipped} skipped.`
            : `Imported ${applyResult.imported} ${applyResult.imported === 1 ? 'purchase line' : 'purchase lines'}, ${applyResult.skipped} skipped.`}
        </p>
        <Button asChild variant="outline">
          <Link href="/purchases">View purchases</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-muted/40 px-4 py-3">
      {hasErrors ? (
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-input"
            checked={validRowsOnly}
            onChange={(e) => onValidRowsOnlyChange(e.target.checked)}
          />
          <span>
            Import the {summary.toImport} valid {summary.toImport === 1 ? 'row' : 'rows'} and skip the{' '}
            {summary.errors} with errors.
          </span>
        </label>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {nothingToImport
            ? 'Nothing to import — every row is skipped or has an error.'
            : blockedByErrors
              ? 'Some rows have errors. Choose to import valid rows only, or fix the file.'
              : `Ready to import ${summary.toImport} ${summary.toImport === 1 ? 'row' : 'rows'}.`}
        </p>
        <Button type="button" onClick={onConfirm} disabled={confirmDisabled}>
          {isApplying ? 'Importing…' : 'Confirm import'}
        </Button>
      </div>

      {applyError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{applyError}</p>
        </div>
      ) : null}
    </div>
  );
}

function SummaryBanner({ report }: { report: ValidationReport }) {
  const { summary } = report;
  const allInvalid = summary.total > 0 && summary.toImport === 0;
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border px-3 py-2.5 text-sm',
        allInvalid
          ? 'border-destructive/30 bg-destructive/10 text-destructive'
          : 'border-border bg-muted/40 text-foreground',
      )}
      role="status"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
        {summary.toImport} to import
      </span>
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <MinusCircle className="h-4 w-4" aria-hidden="true" />
        {summary.skipped} skipped
      </span>
      <span className="inline-flex items-center gap-1.5 text-destructive">
        <XCircle className="h-4 w-4" aria-hidden="true" />
        {summary.errors} with errors
      </span>
      {summary.newModels > 0 ? (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {summary.newModels} new model{summary.newModels === 1 ? '' : 's'}
        </span>
      ) : null}
    </div>
  );
}

const OUTCOME_META = {
  import: { label: 'Import', className: 'bg-success/10 text-success', Icon: CheckCircle2 },
  skip: { label: 'Skip', className: 'bg-secondary text-secondary-foreground', Icon: MinusCircle },
  error: { label: 'Error', className: 'bg-destructive/10 text-destructive', Icon: XCircle },
} as const;

function StatusBadge({ row }: { row: ValidatedRow }) {
  const meta = OUTCOME_META[row.outcome];
  const { Icon } = meta;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', meta.className)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
      {row.outcome === 'import' && row.newModel ? <span className="ml-1 opacity-70">· new</span> : null}
    </span>
  );
}

function ReportView({ report }: { report: ValidationReport }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-foreground">
          Validation · {report.summary.total} {report.summary.total === 1 ? 'row' : 'rows'}
        </p>
        <p className="text-xs text-muted-foreground">Sheet: {report.sheetName}</p>
      </div>

      <SummaryBanner report={report} />

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">Row</th>
              <th scope="col" className="px-4 py-2 font-medium">Status</th>
              {IMPORT_FIELDS.map((f) => (
                <th key={f} scope="col" className="px-4 py-2 font-medium">
                  {FIELD_LABELS[f]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => {
              const isError = row.outcome === 'error';
              return (
                <tr
                  key={row.rowNumber}
                  className={cn(
                    'border-b border-border last:border-0 align-top',
                    isError ? 'bg-destructive/5' : undefined,
                  )}
                >
                  <td className="px-4 py-2 tabular-nums text-muted-foreground">{row.rowNumber}</td>
                  <td className="px-4 py-2">
                    <StatusBadge row={row} />
                    {row.reasons.length > 0 ? (
                      <ul className={cn('mt-1 space-y-0.5 text-xs', isError ? 'text-destructive' : 'text-muted-foreground')}>
                        {row.reasons.map((r, i) => (
                          <li key={i}>
                            {r.field !== 'row' ? <span className="font-medium">{FIELD_LABELS[r.field]}: </span> : null}
                            {r.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </td>
                  {IMPORT_FIELDS.map((f) => (
                    <td key={f} className="px-4 py-2">
                      {row.values[f]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Confirmation and apply arrive in the next step.</p>
    </div>
  );
}
