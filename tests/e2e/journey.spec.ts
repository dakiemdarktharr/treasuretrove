import { test, expect, type Page } from '@playwright/test';

const password = 'Test-only-password-482!';
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on(
    'console',
    (m) => m.type() === 'error' && !/status of 40\d/.test(m.text()) && errors.push(m.text()),
  );
});
test.afterEach(() => expect(errors).toEqual([]));
const live = async (page: Page) => {
  await page.locator('.stage[data-mode=live]').waitFor();
  await page.locator('.loader').waitFor({ state: 'detached' });
};
/** A person can only start once the loading screen has gone. */
const open = async (page: Page, path: string) => {
  await page.goto(path);
  await page.locator('.loader').waitFor({ state: 'detached' });
};
const title = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

test('front page to demo part with the mouse, Back, refresh and pasted links', async ({ page }) => {
  await open(page, '/');
  await live(page);
  await page.getByRole('button', { name: 'NE555' }).click();
  await page.getByRole('link', { name: /NE555P/ }).click();
  await expect(page).toHaveURL('/demo/parts/ne555p');
  await title(page, 'NE555P');
  await page.getByLabel('How many').fill('4');
  await page.getByRole('button', { name: 'Take', exact: true }).click();
  await expect(page.locator('.stock output')).toHaveText('10');
  await page.reload();
  await expect(page.locator('.stock output')).toHaveText('10');
  await page.getByRole('link', { name: 'Amplifiers & timers' }).click();
  await title(page, 'Amplifiers & timers');
  await expect(page.locator('.part')).toHaveCount(3);
  await page.getByRole('link', { name: /Next drawer/ }).click();
  await title(page, 'ADC & DAC');
  await page.goBack();
  await title(page, 'Amplifiers & timers');
  await open(page, '/demo?q=weather');
  await title(page, '4 parts for “weather”');
  await open(page, '/demo/drawers/not-a-drawer');
  await title(page, 'No drawer has that label.');
});

test('clicking the 3D cabinet opens that drawer', async ({ page }) => {
  await open(page, '/demo');
  await live(page);
  await page.locator('.slot a[href="/demo/drawers/servos"] polygon').click();
  await title(page, 'Servos');
  await expect(page.getByRole('link', { name: /SG90/ })).toBeVisible();
});

test('account: recovery key, empty cabinet, file, adjust, edit, delete, sign out, reset', async ({
  page,
}) => {
  const email = `journey-${Date.now()}@example.invalid`;
  await open(page, '/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await title(page, 'Keep this key.');
  const key = await page.locator('code').innerText();
  await expect(page.getByRole('button', { name: 'Open the cabinet' })).toBeDisabled();
  await page.getByLabel('I saved my recovery key').check();
  await page.getByRole('button', { name: 'Open the cabinet' }).click();
  await title(page, 'The cabinet is empty.');

  await page.keyboard.press('n');
  await page.getByLabel('Part ID').fill('ESP32-S3');
  await expect(page.getByLabel('Drawer, suggested')).toBeVisible();
  await page.getByLabel('Quantity').fill('3');
  await page.getByRole('button', { name: 'File it' }).click();
  await title(page, 'ESP32-S3');
  expect(
    await page
      .locator('.one-picture img')
      .evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth)),
  ).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Take', exact: true }).click();
  await expect(page.locator('.stock output')).toHaveText('2');
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Kept in').fill('Shelf 9');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Shelf 9')).toBeVisible();
  await expect(page.locator('.stock output')).toHaveText('2');

  await page.keyboard.press('/');
  await page.keyboard.type('esp32 s3');
  await title(page, /1 part for/);
  await page.keyboard.press('Enter');
  await title(page, 'ESP32-S3');
  await open(page, '/new?id=esp32s3');
  await page.getByRole('button', { name: 'File it' }).click();
  await expect(page.getByText(/already in your inventory/)).toBeVisible();
  await page.goBack();

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(700); // A faster second click counts as a double click.
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByText('This drawer is empty.')).toBeVisible();
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await title(page, /Every electronic/);
  await open(page, '/drawers');
  await expect(page).toHaveURL('/login');

  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Recovery key').fill(key);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('New password').fill(password + 'new');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await title(page, 'Keep this key.');
});

test('phone size: no sideways scroll, bottom bar works', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  for (const path of [
    '/',
    '/login',
    '/demo',
    '/demo?q=weather',
    '/demo/drawers',
    '/demo/drawers/leds',
    '/demo/parts/ne555p',
    '/demo/new',
  ]) {
    await open(page, path);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      path,
    ).toBeLessThanOrEqual(0);
  }
  await page
    .getByRole('navigation', { name: 'Main, phone' })
    .getByRole('link', { name: 'Drawers' })
    .tap();
  await title(page, /drawers hold parts/);
  await page.close();
});

test('reduced motion and no WebGL still work', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await open(page, '/demo');
  await page.locator('.stage[data-mode=still]').waitFor();
  await page.locator('.slot a[href="/demo/drawers/leds"] polygon').click();
  await title(page, 'LEDs');
  await page.close();
});

test('found by hand testing: scroll, search typing, double click, recovery key, edit then Back', async ({
  page,
}) => {
  await open(page, '/demo');
  await live(page);
  // Back returns to the same place in a long list.
  await page.evaluate(() => scrollTo(0, 3000));
  await page.locator('.part-link').nth(24).click();
  await expect(page.locator('.stock')).toBeVisible();
  await page.goBack();
  await title(page, /pieces/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2900);
  // The search field keeps every character and the caret, even at scanner speed.
  const search = page.getByLabel('Search parts');
  await search.click();
  await page.keyboard.type('abcd');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('XY');
  await expect(search).toHaveValue('abXYcd');
  await expect(page).toHaveURL('/demo?q=abXYcd');
  // A double click only asks.
  await open(page, '/demo/parts/sg90');
  await page.getByRole('button', { name: 'Delete' }).dblclick();
  await expect(page.getByRole('button', { name: 'Delete for good' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page
    .getByRole('link', { name: 'SG90' })
    .or(page.getByRole('link', { name: 'Edit' }))
    .click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL('/demo/parts/sg90');
  // The recovery key survives Back.
  await open(page, '/login');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(`key-${Date.now()}@example.invalid`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await title(page, 'Keep this key.');
  await page.goBack();
  await title(page, 'Keep this key.');
  await page.getByLabel('I saved my recovery key').check();
});

test('the loading screen lasts about two seconds and blocks the page until it leaves', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('status', { name: 'Loading TreasureTrove' })).toBeVisible();
  await expect(page.locator('.app')).toHaveAttribute('inert', '');
  await page.locator('.loader[data-on=false]').waitFor({ state: 'attached' });
  const shown = await page.evaluate(
    () => performance.now() - performance.getEntriesByName('first-contentful-paint')[0].startTime,
  );
  expect(shown).toBeGreaterThan(1950);
  await expect(page.locator('.app')).not.toHaveAttribute('inert', '');
  await page.locator('.loader').waitFor({ state: 'detached' });
  // It never comes back between pages.
  await page.getByRole('link', { name: 'Open the demo' }).click();
  await title(page, /pieces/);
  await expect(page.locator('.loader')).toHaveCount(0);
});
