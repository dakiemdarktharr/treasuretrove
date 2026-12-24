import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { Client, freshDb, advance, PASSWORD } from './support/harness';
import { proxy } from '../src/proxy';

const EMAIL = 'owner@example.com';
const WRONG = 'wrong-password-123456';
async function account() {
  const fake = await freshDb();
  const owner = new Client();
  const registered = await owner.register(EMAIL);
  assert.equal(registered.status, 200);
  return { fake, owner, recovery: registered.body.recoveryKey as string };
}
const statuses = async (tries: number, attempt: () => Promise<{ status: number }>) => {
  const seen: Record<number, number> = {};
  for (const reply of await Promise.all(Array.from({ length: tries }, attempt)))
    seen[reply.status] = (seen[reply.status] || 0) + 1;
  return seen;
};

test('one address cannot lock the owner out, even in parallel', async () => {
  await account();
  const attacker = new Client('198.51.100.1');
  assert.deepEqual(await statuses(30, () => attacker.login(EMAIL, WRONG)), { 401: 10, 429: 20 });
  assert.equal((await new Client().login(EMAIL)).status, 200);
});

test('a distributed attack is capped and never blocks a browser that signed in before', async () => {
  const { owner } = await account();
  await owner.auth('logout');
  let guesses = 0;
  for (let i = 0; i < 8; i++) {
    const attacker = new Client(`198.51.100.${i + 1}`);
    for (let j = 0; j < 10; j++) if ((await attacker.login(EMAIL, WRONG)).status === 401) guesses++;
  }
  assert.equal(guesses, 50);
  assert.equal((await owner.login(EMAIL)).status, 200);
  const stranger = new Client();
  assert.equal((await stranger.login(EMAIL)).status, 429);
  advance(15 * 60_000);
  assert.equal((await stranger.login(EMAIL)).status, 200);
});

test('successful sign-ins do not use up the failure allowance', async () => {
  await account();
  const client = new Client();
  for (let i = 0; i < 15; i++) {
    client.jar.clear();
    assert.equal((await client.login(EMAIL)).status, 200);
  }
});

test('a trusted browser is still limited, and only for its own account', async () => {
  const { owner } = await account();
  assert.deepEqual(await statuses(30, () => owner.login(EMAIL, WRONG)), { 401: 10, 429: 20 });
  // Its trust does not carry to another email: the shared per-address limits apply there.
  await new Client().register('victim@example.com');
  owner.ip = '198.51.100.9';
  assert.deepEqual(await statuses(30, () => owner.login('victim@example.com', WRONG)), {
    401: 10,
    429: 20,
  });
});

test('recovery still works during an attack, once, and resets trust', async () => {
  const { owner, recovery, fake } = await account();
  for (let i = 0; i < 6; i++) {
    const attacker = new Client(`198.51.100.${i + 1}`);
    for (let j = 0; j < 10; j++) await attacker.login(EMAIL, WRONG);
  }
  const helper = new Client();
  const wrong = { email: EMAIL, password: PASSWORD, recovery: '0'.repeat(48) };
  assert.equal((await helper.auth('recover', wrong)).status, 401);
  const body = { email: EMAIL, password: 'A-new-password-93!', recovery };
  const replies = await Promise.all([helper.auth('recover', body), helper.auth('recover', body)]);
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 401]);
  assert.equal((await helper.auth('recover', body)).status, 401);
  assert.equal((await owner.list()).status, 401);
  assert.equal(await fake.collection('devices').countDocuments(), 1);
});

test('sign-up probing for existing accounts is throttled per address', async () => {
  await account();
  const prober = new Client('198.51.100.7');
  let answers = 0;
  for (let hour = 0; hour < 4; hour++) {
    for (let i = 0; i < 10; i++) {
      const email = i % 2 ? EMAIL : `probe${hour}-${i}@example.com`;
      if ((await prober.register(email)).status !== 429) answers++;
    }
    advance(60 * 60_000);
  }
  assert.equal(answers, 15);
});

test('IPv6 addresses in one /64 share a limit', async () => {
  await account();
  let i = 0;
  const seen = await statuses(20, () =>
    new Client(`2001:db8:1:2::${(++i).toString(16)}`).login(EMAIL, WRONG),
  );
  assert.deepEqual(seen, { 401: 10, 429: 10 });
});

test('new accounts stop at the site-wide daily ceiling', async () => {
  const { fake } = await account();
  for (let i = 1; i < 200; i++)
    assert.equal((await new Client(`10.0.${i}.1`).register(`u${i}@example.com`)).status, 200);
  const reply = await new Client('10.1.0.1').register('late@example.com');
  assert.equal(reply.status, 429);
  assert.match(reply.body.error, /sign-ups are paused/);
  assert.equal(await fake.collection('users').countDocuments(), 200);
  advance(86_400_000);
  assert.equal((await new Client('10.1.0.2').register('late@example.com')).status, 200);
});

test('production uses __Host- cookies and still accepts an existing tt_session', async () => {
  const env = process.env as Record<string, string | undefined>;
  const before = env.NODE_ENV;
  const { owner } = await account();
  const legacy = owner.jar.get('tt_session')!;
  env.NODE_ENV = 'production';
  try {
    const old = new Client();
    old.jar.set('tt_session', legacy);
    assert.equal((await old.list()).status, 200);
    const signedIn = await old.login(EMAIL);
    const cookies = signedIn.response.headers.getSetCookie();
    const session = cookies.find((c) => c.startsWith('__Host-tt_session='))!;
    for (const flag of ['Secure', 'HttpOnly', 'Path=/', 'SameSite=lax'])
      assert.ok(session.includes(flag), flag);
    assert.ok(!session.includes('Domain='));
    assert.deepEqual(
      [...old.jar.keys()].sort(),
      ['__Host-tt_device', '__Host-tt_session'],
      'the unprefixed cookie is retired',
    );
    assert.equal((await old.list()).status, 200);
    const stale = new Client();
    stale.jar.set('tt_session', legacy);
    await stale.auth('logout');
    stale.jar.set('tt_session', legacy);
    assert.equal((await stale.list()).status, 401);
  } finally {
    env.NODE_ENV = before;
  }
});

test('pages get a fresh nonce policy without inline or eval script', () => {
  const policy = () =>
    proxy(new NextRequest('http://localhost/')).headers.get('content-security-policy')!;
  const first = policy();
  const script = first.split('; ').find((d) => d.startsWith('script-src'))!;
  assert.match(script, /'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  assert.doesNotMatch(script, /unsafe/);
  assert.notEqual(first, policy());
});

// A prebuilt page has no nonce, so the policy above would block all of its scripts.
test('every page is rendered per request', () => {
  const dynamic = (file: string) =>
    /export const dynamic = 'force-dynamic'|await connection\(\)/.test(readFileSync(file, 'utf8'));
  if (dynamic('src/app/layout.tsx')) return;
  const pages = readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('page.tsx'),
  );
  assert.ok(pages.length);
  for (const page of pages)
    assert.ok(dynamic(`src/app/${page}`), `${page} must be dynamic for the nonce CSP`);
});
