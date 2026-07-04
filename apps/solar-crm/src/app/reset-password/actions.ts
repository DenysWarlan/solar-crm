'use server';

import { redirect } from 'next/navigation';
import { completePasswordReset } from '@/modules/auth/password-reset.service';
import { resetCompleteSchema } from '@/lib/schemas';

export interface ResetCompleteState {
  error?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid: 'This reset link is invalid. Ask an administrator for a new one.',
  used: 'This reset link has already been used. Ask an administrator for a new one.',
  expired: 'This reset link has expired. Ask an administrator for a new one.',
};

export async function completeResetAction(
  _prevState: ResetCompleteState,
  formData: FormData
): Promise<ResetCompleteState> {
  const parsed = resetCompleteSchema.safeParse({
    token: formData.get('token'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.message ?? 'Please check your entries.' };
  }

  const result = await completePasswordReset(
    parsed.data.token,
    parsed.data.password
  );

  if (!result.ok) {
    return { error: ERROR_MESSAGES[result.error ?? 'invalid'] };
  }

  redirect('/login?reset=success');
}
