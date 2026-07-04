import type { Metadata } from 'next';
import Link from 'next/link';
import { ResetForm } from './reset-form';

export const metadata: Metadata = {
  title: 'Set a new password · Solar Installation CRM',
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-background p-8 shadow-sm">
        <div className="mb-6 space-y-1 text-center">
          <h1 className="text-xl font-semibold tracking-tight">
            Set a new password
          </h1>
          <p className="text-sm text-muted-foreground">
            Choose a new password for your account.
          </p>
        </div>

        {token ? (
          <ResetForm token={token} />
        ) : (
          <div className="space-y-4 text-center">
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              This reset link is missing its token. Ask an administrator to
              issue a new one.
            </p>
            <Link
              href="/login"
              className="text-sm text-info underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
