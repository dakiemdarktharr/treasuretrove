/** Calls the real route handlers against the in-memory database, with a per-client cookie jar. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { mock } from 'node:test';
import { NextRequest } from 'next/server';
import { ensureIndexes } from '../../src/lib/db';
import { createFakeDb } from './fake-db';

type Jar = Map<string, string>;
const current = new AsyncLocalStorage<Jar>();
// Outside a Next server there is no request scope, so cookies() reads the calling client's jar.
const headers = require('next/headers');
headers.cookies = async () => ({
  get: (name: string) => {
    const value = current.getStore()?.get(name);
    return value === undefined ? undefined : { name, value };
  },
});

// Rate-limit windows are clock buckets. Stand just after a UTC midnight so none rolls over mid-test.
const DAY = 86_400_000;
mock.method(Date, 'now', () => clock);
let clock = Math.ceil(new Date().getTime() / DAY) * DAY + 60_000;
export const advance = (ms: number) => void (clock += ms);

const auth = require('../../src/app/api/auth/[action]/route');
const parts = require('../../src/app/api/parts/route');
const item = require('../../src/app/api/parts/[id]/route');
const photo = require('../../src/app/api/parts/[id]/photo/route');

export const ORIGIN = 'http://localhost:4311';
export const PASSWORD = 'Test-only-password-482!';

export async function freshDb() {
  const fake = createFakeDb();
  await ensureIndexes(fake.db);
  global.treasureDb = Promise.resolve(fake.db);
  return fake;
}

export type Reply = { status: number; body: any; response: Response };
let nextAddress = 1;

export class Client {
  jar: Jar = new Map();
  constructor(public ip = `192.0.2.${nextAddress++}`) {}
  private async send(
    handler: (req: NextRequest, context: any) => Promise<Response>,
    method: string,
    path: string,
    params: Record<string, string>,
    body?: unknown,
    origin: string | null = ORIGIN,
  ): Promise<Reply> {
    const sent = new Headers({ host: 'localhost:4311', 'x-forwarded-for': this.ip });
    if (origin !== null) sent.set('origin', origin);
    if (body !== undefined) sent.set('content-type', 'application/json');
    if (this.jar.size) sent.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const request = new NextRequest(ORIGIN + path, {
      method,
      headers: sent,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const response: any = await current.run(new Map(this.jar), () =>
      handler(request, { params: Promise.resolve(params) }),
    );
    for (const cookie of response.cookies?.getAll() ?? []) {
      if (cookie.value) this.jar.set(cookie.name, cookie.value);
      else this.jar.delete(cookie.name);
    }
    const json = response.headers.get('content-type')?.includes('application/json');
    return { status: response.status, body: json ? await response.json() : null, response };
  }
  auth(action: string, body: unknown = {}, origin?: string | null) {
    return this.send(auth.POST, 'POST', `/api/auth/${action}`, { action }, body, origin);
  }
  register(email: string) {
    return this.auth('register', { email, password: PASSWORD });
  }
  login(email: string, password = PASSWORD) {
    return this.auth('login', { email, password });
  }
  list() {
    return this.send(parts.GET, 'GET', '/api/parts', {});
  }
  create(body: unknown, origin?: string | null) {
    return this.send(parts.POST, 'POST', '/api/parts', {}, body, origin);
  }
  patch(id: string, body: unknown, origin?: string | null) {
    return this.send(item.PATCH, 'PATCH', `/api/parts/${id}`, { id }, body, origin);
  }
  remove(id: string, origin?: string | null) {
    return this.send(item.DELETE, 'DELETE', `/api/parts/${id}`, { id }, undefined, origin);
  }
  picture(id: string) {
    return this.send(photo.GET, 'GET', `/api/parts/${id}/photo`, { id });
  }
}
