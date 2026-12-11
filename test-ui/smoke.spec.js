import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const capture = process.env.CAPTURE_SCREENSHOTS === '1';

async function image(page, name) {
  if (!capture) return;
  await mkdir('docs/screenshots', { recursive: true });
  await page.locator('img').evaluateAll(images => images.forEach(item => { item.loading = 'eager'; }));
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, item => item.decode()));
  });
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png', fullPage: true });
}

test('member registration, search, booking, sold-out state, cancellation, and mobile layout', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Riya');
  await page.getByLabel('Email').fill('riya@example.test');
  await page.getByLabel('Password', { exact: true }).fill('browser member fixture');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('article')).toHaveCount(6);
  await image(page, 'upcoming-events');

  await page.getByRole('button', { name: 'Theatre' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Event name').fill('Stage');
  await page.getByLabel('Venue', { exact: true }).fill('Ranga');
  await page.getByLabel('Max price (₹)').fill('1300');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  const event = page.getByRole('article').filter({ hasText: 'Stage After Dark' });
  await expect(event).toContainText('26 seats available');
  await event.getByRole('button', { name: 'Book' }).click();
  await page.getByLabel('Number of tickets').fill('26');
  await expect(page.getByRole('dialog')).toContainText('₹32,500');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Booking confirmed.' })).toBeVisible();
  await expect(event.getByRole('button', { name: 'Book' })).toBeDisabled();

  await page.getByRole('link', { name: 'View your bookings' }).click();
  await expect(page.getByRole('article')).toContainText('Confirmed', { ignoreCase: true });
  await image(page, 'my-bookings');
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByRole('article')).toContainText('Cancelled', { ignoreCase: true });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('riya@example.test');
  await page.getByLabel('Password').fill('browser member fixture');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(event).toContainText('26 seats available');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await image(page, 'mobile-events');
  expect(errors).toEqual([]);
});

test('admin creates, edits, adds seats, and deletes an event', async ({ page }) => {
  await page.goto('/#login');
  await page.getByLabel('Email').fill('admin@example.test');
  await page.getByLabel('Password').fill('local admin fixture only');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Admin', exact: true }).click();
  const eventSearch = page.locator('.filter-form').getByLabel('Event name');
  await page.getByRole('button', { name: 'Add event' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Event code').fill('BROWSER-EVENT');
  await modal.getByLabel('Category').fill('Theatre');
  await modal.getByLabel('Event name').fill('Studio Preview');
  await modal.getByLabel('Venue').fill('Studio One');
  await modal.getByLabel('Start date and time (local)').fill('2090-03-01T18:00');
  await modal.getByLabel('Ticket price (₹)').fill('750.50');
  await modal.getByLabel('Available seats').fill('3');
  await modal.getByRole('button', { name: 'Create event' }).click();

  await page.getByRole('button', { name: 'Edit Studio Preview' }).click();
  await modal.getByLabel('Event name').fill('Studio Preview Updated');
  await modal.getByRole('button', { name: 'Save changes' }).click();
  await eventSearch.fill('No matching event');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('No events found')).toBeVisible();
  await expect(page.getByText('Try a different search or clear your filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await eventSearch.fill('Studio Preview Updated');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Stage After Dark' })).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByRole('button', { name: 'Add seats to Studio Preview Updated' }).click();
  await modal.getByLabel('Seats to add').fill('5');
  await modal.getByRole('button', { name: 'Add seats' }).click();
  const row = page.getByRole('article').filter({ hasText: 'Studio Preview Updated' });
  await expect(row).toContainText('8 available');
  await image(page, 'admin-events');

  await page.getByRole('button', { name: 'Delete Studio Preview Updated' }).click();
  await modal.getByRole('button', { name: 'Delete event' }).click();
  await expect(row).toHaveCount(0);
});
