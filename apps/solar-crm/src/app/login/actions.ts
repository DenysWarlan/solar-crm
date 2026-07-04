'use server';

import { AuthError } from 'next-auth';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { signIn } from '@/lib/auth';
import { loginSchema } from '@/lib/schemas';
import {
  checkRateLimit,
  clearAttempts,
  recordFailedAttempt,
} from '@/modules/auth/rate-limit';

export interface LoginState {
  error?: string;
}

// A single generic message for every failure mode — bad credentials, unknown
// email, archived/inactive account — so the response never reveals whether an
// account exists (FR-1, no user enumeration).
const GENERIC_ERROR = 'Invalid email or password.';
const RATE_LIMITED = 'Too many attempts. Please wait a few minutes and try again.';

export async function loginAction(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: GENERIC_ERROR };
  }

  const { email, password } = parsed.data;

  const requestHeaders = await headers();
  const ip =
    requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

  if (checkRateLimit(email, ip).limited) {
    return { error: RATE_LIMITED };
  }

  try {
    await signIn('credentials', { email, password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      recordFailedAttempt(email, ip);
      return { error: GENERIC_ERROR };
    }
    throw error;
  }

  clearAttempts(email, ip);
  redirect('/dashboard');
}
