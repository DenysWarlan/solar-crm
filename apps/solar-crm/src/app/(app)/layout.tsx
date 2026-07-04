import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/modules/auth/session.service';
import { Sidebar } from '@/components/shell/sidebar';
import { TopBar } from '@/components/shell/top-bar';

/**
 * The authenticated app shell (Story 1.5): a role-filtered sidebar + sticky top
 * bar wrapping every signed-in surface. Auth is enforced by middleware; this
 * re-check (AD-11) is defense in depth and supplies the current role that drives
 * the nav.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    // The session may still carry a valid JWT for a user who is no longer
    // authoritative (deactivated, archived, or tokenVersion bumped). A bare
    // redirect to /login would loop, because edge middleware still sees the
    // token as logged-in and bounces it back. Route through /signout to clear
    // the cookie first (AD-11).
    redirect('/signout');
  }

  return (
    <div className="flex h-screen overflow-hidden bg-muted">
      <Sidebar role={user.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar email={user.email} name={user.name} role={user.role} />
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-6 py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
