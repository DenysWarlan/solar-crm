import { redirect } from 'next/navigation';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { getSettings, monetaryDataExists } from '@/modules/settings/settings.service';
import { SettingsForm } from './settings-form';

export const metadata = { title: 'Settings · Solar Installation CRM' };

export default async function SettingsPage() {
  try {
    await requireRole('settings', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const [settings, currencyLocked] = await Promise.all([
    getSettings(),
    monetaryDataExists(),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Company details, the default currency, the low-stock threshold, and
          reporting defaults. Changes take effect immediately.
        </p>
      </div>
      <SettingsForm settings={settings} currencyLocked={currencyLocked} />
    </div>
  );
}
