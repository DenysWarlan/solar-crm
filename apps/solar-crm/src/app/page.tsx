import { redirect } from 'next/navigation';

// The root is behind the auth middleware; send signed-in users to their
// dashboard. Unauthenticated requests are redirected to /login by middleware
// before they reach here.
export default function Index() {
  redirect('/dashboard');
}
