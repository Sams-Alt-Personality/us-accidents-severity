import { APIRequestContext, expect, test } from '@playwright/test';

const API = process.env['API_URL'] ?? 'http://localhost:8080';
const password = 'test-pass-1';
const newEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function register(request: APIRequestContext) {
  const response = await request.post(`${API}/api/register`, {
    data: { name: 'API Test', email: newEmail(), password },
  });
  expect(response.status()).toBe(201);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

test('a user can register, predict from a record, see it saved, and log in again', async ({ page }) => {
  const email = newEmail();
  await page.goto('/');
  await page.getByRole('button', { name: 'I need an account' }).click();
  await page.getByLabel('Name').fill('E2E User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Logged in as E2E User')).toBeVisible();

  await page.getByRole('button', { name: 'Accident records' }).click();
  // The prediction form also has a State field, so look only inside the records panel.
  const records = page.locator('app-records');
  await records.getByLabel('State').selectOption('TX');
  await expect(records.getByRole('cell', { name: /, TX$/ }).first()).toBeVisible();
  await expect(records.getByRole('cell', { name: /, (?!TX)[A-Z]{2}$/ })).toHaveCount(0);
  await records.getByRole('button', { name: /^Details for/ }).first().click();
  await page.getByRole('button', { name: 'Use in prediction form' }).click();
  await page.getByRole('button', { name: 'Predict severity' }).click();
  await expect(page.locator('.sevbox b')).toHaveText(/^[1-4]$/);
  const severity = await page.locator('.sevbox b').innerText();

  await page.getByRole('button', { name: 'My predictions' }).click();
  const row = page.locator('app-history tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row.locator('td').nth(4)).toHaveText(severity);

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByText('Logged in as E2E User')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Logged in as E2E User')).toBeVisible();
});

test('a wrong password shows an error', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('wrong-pass');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password');
});

test('every dataset record on a page gets a valid prediction', async ({ request }) => {
  const headers = await register(request);
  const { items, total } = await (await request.get(`${API}/api/records?page=3`)).json();
  expect(total).toBe(2000);
  for (const item of items.slice(0, 5)) {
    const record = await (await request.get(`${API}/api/records/${item.id}`)).json();
    const response = await request.post(`${API}/api/predict`, { headers, data: record.features });
    expect(response.status()).toBe(201);
    const result = await response.json();
    expect([1, 2, 3, 4]).toContain(result.prediction);
    expect(result.probabilities.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(1, 5);
    const saved = await (await request.get(`${API}/api/predictions/${result.id}`, { headers })).json();
    expect(saved.input).toEqual(record.features);
  }
});

test('the API refuses anonymous and incomplete predictions', async ({ request }) => {
  expect((await request.post(`${API}/api/predict`, { data: { Month: 1 } })).status()).toBe(401);
  const response = await request.post(`${API}/api/predict`, {
    headers: await register(request), data: { Month: 1 },
  });
  expect(response.status()).toBe(422);
  expect((await response.json()).missing).toHaveLength(35);
});

test('the browser can call the PHP API directly through CORS', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async api => {
    const response = await fetch(`${api}/api/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    return response.status;
  }, API);
  expect(result).toBe(401);
});

test('several users can log in at the same moment', async ({ request }) => {
  const email = newEmail();
  await request.post(`${API}/api/register`, { data: { name: 'Parallel', email, password } });
  const responses = await Promise.all(Array.from({ length: 20 }, () =>
    request.post(`${API}/api/login`, { data: { email, password } })));
  expect(responses.map(response => response.status())).toEqual(Array(20).fill(200));
});
