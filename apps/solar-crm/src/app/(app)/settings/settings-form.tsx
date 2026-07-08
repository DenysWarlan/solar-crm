'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, Save } from 'lucide-react';
import { updateSettingsAction, type SettingsActionResult } from './actions';

interface AppSettings {
  companyName: string | null;
  companyEmail: string | null;
  companyPhone: string | null;
  companyAddress: string | null;
  defaultCurrency: string;
  defaultLowStockThreshold: number;
  reportingRangeMonths: number;
  laborPricePerKw: string;
}

interface Props {
  settings: AppSettings;
  currencyLocked: boolean;
}

function Banner({ kind, message }: { kind: 'error' | 'success'; message: string }) {
  const isError = kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={
        isError
          ? 'flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
          : 'flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground'
      }
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <p>{message}</p>
    </div>
  );
}

const fieldClass =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60';
const labelClass = 'block text-xs font-medium text-muted-foreground';

export function SettingsForm({ settings, currencyLocked }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    // A disabled currency input is omitted from FormData; re-add the locked value
    // so the server sees an unchanged currency (which it always allows).
    if (currencyLocked) fd.set('defaultCurrency', settings.defaultCurrency);
    setError(null);
    setSaved(false);
    start(async () => {
      const res: SettingsActionResult = await updateSettingsAction(fd);
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8">
      {error ? <Banner kind="error" message={error} /> : null}
      {saved ? <Banner kind="success" message="Settings saved." /> : null}

      <section className="space-y-4 rounded-md border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">Company</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="companyName" className={labelClass}>Company name</label>
            <input id="companyName" name="companyName" type="text" defaultValue={settings.companyName ?? ''} disabled={pending} className={fieldClass} />
          </div>
          <div className="space-y-1">
            <label htmlFor="companyEmail" className={labelClass}>Email</label>
            <input id="companyEmail" name="companyEmail" type="email" defaultValue={settings.companyEmail ?? ''} disabled={pending} className={fieldClass} />
          </div>
          <div className="space-y-1">
            <label htmlFor="companyPhone" className={labelClass}>Phone</label>
            <input id="companyPhone" name="companyPhone" type="text" defaultValue={settings.companyPhone ?? ''} disabled={pending} className={fieldClass} />
          </div>
          <div className="space-y-1">
            <label htmlFor="companyAddress" className={labelClass}>Address</label>
            <input id="companyAddress" name="companyAddress" type="text" defaultValue={settings.companyAddress ?? ''} disabled={pending} className={fieldClass} />
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-md border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">Financial &amp; inventory</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="defaultCurrency" className={labelClass}>Default currency</label>
            <input
              id="defaultCurrency"
              name="defaultCurrency"
              type="text"
              maxLength={3}
              defaultValue={settings.defaultCurrency}
              disabled={pending || currencyLocked}
              aria-describedby={currencyLocked ? 'currency-lock' : undefined}
              className={`${fieldClass} uppercase`}
            />
            {currencyLocked ? (
              <p id="currency-lock" className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Locked — monetary data already exists.
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">3-letter code (e.g. USD). Locks once amounts exist.</p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="defaultLowStockThreshold" className={labelClass}>Low-stock threshold</label>
            <input id="defaultLowStockThreshold" name="defaultLowStockThreshold" type="number" min={0} step={1} defaultValue={settings.defaultLowStockThreshold} disabled={pending} className={fieldClass} />
            <p className="text-[11px] text-muted-foreground">Fallback when a model has no per-item threshold.</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="reportingRangeMonths" className={labelClass}>Reporting window (months)</label>
            <input id="reportingRangeMonths" name="reportingRangeMonths" type="number" min={1} max={60} step={1} defaultValue={settings.reportingRangeMonths} disabled={pending} className={fieldClass} />
            <p className="text-[11px] text-muted-foreground">Default rolling range on the reports page.</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="laborPricePerKw" className={labelClass}>Labor price per kW</label>
            <input id="laborPricePerKw" name="laborPricePerKw" type="text" inputMode="decimal" defaultValue={settings.laborPricePerKw} disabled={pending} className={fieldClass} />
            <p className="text-[11px] text-muted-foreground">Default for the project labor calculator (can be overridden per project).</p>
          </div>
        </div>
      </section>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center justify-center gap-1 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        <Save className="h-4 w-4" aria-hidden="true" />
        Save settings
      </button>
    </form>
  );
}
