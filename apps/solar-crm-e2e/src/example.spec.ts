import { test, expect } from '@playwright/test';

test('unauthenticated visitors are redirected to the login page', async ({
  page,
}) => {
  await page.goto('/');

  // The auth middleware sends anonymous requests to /login (FR-1).
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole('heading', { name: 'Solar Installation CRM' })
  ).toBeVisible();
});
