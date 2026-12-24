import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { cookies } from 'next/headers';
import { getDb, type SessionRecord, type UserRecord } from './db';
import { type NextRequest, NextResponse } from 'next/server';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt)).toString('hex')}`;
}
export async function verifyPassword(password: string, hash: string) {
  const [salt, value] = hash.split(':');
  const actual = await derive(password, salt);
  const expected = Buffer.from(value, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const SESSION_COOKIE = 'tt_session';
export const DEVICE_COOKIE = 'tt_device';
const isProduction = () => process.env.NODE_ENV === 'production';
/** `__Host-` pins a cookie to this exact HTTPS host. Development runs on plain HTTP. */
export const cookieName = (base: string) => (isProduction() ? `__Host-${base}` : base);
export const cookieOptions = (maxAge?: number) => ({
  httpOnly: true,
  secure: isProduction(),
  sameSite: 'lax' as const,
  path: '/',
  ...(maxAge === undefined ? {} : { maxAge }),
});
/** The current cookie name first, then the unprefixed one issued before the prefix existed. */
export const sessionCookieNames = () => [...new Set([cookieName(SESSION_COOKIE), SESSION_COOKIE])];
export const isToken = (value: string | undefined): value is string =>
  !!value && /^[a-f0-9]{64}$/.test(value);
export async function currentUser() {
  const store = await cookies();
  for (const name of sessionCookieNames()) {
    const token = store.get(name)?.value;
    if (!isToken(token)) continue;
    const db = await getDb();
    const session = await db
      .collection<SessionRecord>('sessions')
      .findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
    if (!session) continue;
    const user = await db
      .collection<UserRecord>('users')
      .findOne({ _id: session.userId }, { projection: { email: 1 } });
    if (user) return user;
  }
  return null;
}
export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
/** Vercel overwrites these headers, so callers cannot choose their own address there. */
export function clientIp(req: NextRequest) {
  const ip = (
    req.headers.get('x-vercel-forwarded-for') ||
    req.headers.get('x-forwarded-for') ||
    'local'
  )
    .split(',')[0]
    .trim();
  if (!isIPv6(ip) || ip.includes('.')) return ip;
  // One connection usually owns a whole IPv6 /64, so limit the block rather than one address.
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const full = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return full
    .slice(0, 4)
    .map((part) => parseInt(part, 16).toString(16))
    .join(':');
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new ApiError(401, 'Please sign in to continue.');
  return user;
}
export function checkOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  const allowedHost = req.headers.get('host');
  let host: string | undefined;
  try {
    // `Origin: null` and other unparsable values are refused, not treated as a server fault.
    host = origin ? new URL(origin).host : undefined;
  } catch {}
  if (!host || host !== allowedHost)
    throw new ApiError(403, 'Request not allowed. Refresh and try again.');
}
export async function readBody(req: NextRequest, max = 3_000_000) {
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    throw new ApiError(415, 'Send JSON data.');
  if (Number(req.headers.get('content-length') || 0) > max)
    throw new ApiError(413, 'Image is too large. Choose a smaller picture.');
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError(400, 'Missing request data.');
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > max) {
      await reader.cancel();
      throw new ApiError(413, 'Image is too large. Choose a smaller picture.');
    }
    chunks.push(value);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body');
    return body;
  } catch {
    throw new ApiError(400, 'Invalid request data.');
  }
}
/**
 * Counts one attempt in a shared, fixed window and throws once `maximum` is passed. The returned
 * function gives the attempt back, for counters that should only remember failures. Counting before
 * the work (not after) keeps a burst of parallel requests inside the limit.
 */
export async function rateLimit(
  key: string,
  maximum: number,
  windowMs: number,
  message = 'Too many attempts. Please try again later.',
) {
  const db = await getDb();
  const bucket = Math.floor(Date.now() / windowMs);
  const id = hashToken(`${key}:${bucket}`);
  const limits = db.collection<{ _id: string; count: number; expiresAt: Date }>('limits');
  const result = await limits.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
    { upsert: true, returnDocument: 'after' },
  );
  if ((result?.count || 0) > maximum) throw new ApiError(429, message);
  return async () => {
    await limits.updateOne({ _id: id }, { $inc: { count: -1 } });
  };
}
const memoryCounts = new Map<string, { bucket: number; count: number }>();
/**
 * A per-server-instance limit with no database write, for cheap high-volume reads. Best effort:
 * it damps a runaway loop but is not a hard quota.
 */
export function memoryLimit(key: string, maximum: number, windowMs: number) {
  const bucket = Math.floor(Date.now() / windowMs);
  const entry = memoryCounts.get(key);
  const count = entry?.bucket === bucket ? entry.count + 1 : 1;
  if (memoryCounts.size >= 5000 && !entry) memoryCounts.clear();
  memoryCounts.set(key, { bucket, count });
  if (count > maximum) throw new ApiError(429, 'Too many picture requests. Wait a few minutes.');
}
export function apiFailure(error: unknown) {
  if (error instanceof ApiError)
    return NextResponse.json({ error: error.message }, { status: error.status });
  // Never log connection strings, request bodies, passwords or database error messages.
  console.error(
    'TreasureTrove request failed:',
    error instanceof Error ? error.name : 'UnknownError',
    // Codes such as ENOTFOUND or ETIMEOUT name the kind of failure and carry no secrets.
    String((error as { code?: unknown })?.code ?? 'no code').slice(0, 40),
    String((error as { syscall?: unknown })?.syscall ?? '').slice(0, 40),
  );
  return NextResponse.json(
    { error: 'Could not reach your inventory. Please try again.' },
    { status: 503 },
  );
}
