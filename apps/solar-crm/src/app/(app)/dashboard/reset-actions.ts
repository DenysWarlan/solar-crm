'use server';

import { requireRole, AuthorizationError } from '@/lib/rbac';
import { initiatePasswordReset } from '@/modules/auth/password-reset.service';
import { resetRequestSchema } from '@/lib/schemas';

export interface ResetRequestState {
  message?: string;
  error?: string;
}

// Same confirmation regardless of whether the email exists — no enumeration
// (FR-1). In production the reset link is emailed to the user; here it is
// written to the server log as a stand-in.
const GENERIC_CONFIRMATION =
  'If an account exists for that email, a password reset link has been issued.';

export async function requestResetAction(
  _prevState: ResetRequestState,
  formData: FormData
): Promise<ResetRequestState> {
  // Authorization is enforced server-side through the one RBAC guard (AD-5),
  // never by trusting the hidden UI. Issuing a reset is a Settings mutation,
  // which only Admin holds in the §10 matrix. The guard re-reads the caller per
  // request (AD-11), so a demoted or deactivated Admin is rejected here.
  let admin;
  try {
    admin = await requireRole('settings', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { error: 'Not authorized.' };
    }
    throw err;
  }

  const parsed = resetRequestSchema.safeParse({ email: formData.get('email') });
  if (!parsed.success) {
    return { error: 'Enter a valid email address.' };
  }

  const ticket = await initiatePasswordReset(parsed.data.email, admin.id);

  if (ticket) {
    // Stand-in for sending an email. The Admin never sees this, preserving
    // enumeration parity in the response above.
    const url = `/reset-password?token=${ticket.rawToken}`;
    console.info(
      `[password-reset] link for ${parsed.data.email}: ${url} (expires ${ticket.expiresAt.toISOString()})`
    );
  }

  return { message: GENERIC_CONFIRMATION };
}
