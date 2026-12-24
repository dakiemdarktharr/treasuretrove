import { randomBytes } from 'node:crypto';
import { ObjectId, MongoServerError, type Db } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, type UserRecord, type SessionRecord, type DeviceRecord } from '@/lib/db';
import {
  apiFailure,
  ApiError,
  checkOrigin,
  clientIp,
  cookieName,
  cookieOptions,
  hashPassword,
  verifyPassword,
  hashToken,
  isToken,
  rateLimit,
  readBody,
  safeEqual,
  sessionCookieNames,
  DEVICE_COOKIE,
  SESSION_COOKIE,
} from '@/lib/security';

export const runtime = 'nodejs';
const credentials = z.object({
  email: z
    .email('Enter a valid email.')
    .max(254)
    .transform((v) => v.toLowerCase().trim()),
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
  remember: z.boolean().default(false),
  recovery: z.string().max(100).optional(),
});

const QUARTER_HOUR = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const DEVICE_LIFETIME = 180 * DAY;
const SIGNUPS_PER_DAY = 200;

/** The id of this browser's device record, if it has signed in to this account before. */
async function knownDevice(db: Db, req: NextRequest, userId: ObjectId) {
  const token = req.cookies.get(cookieName(DEVICE_COOKIE))?.value;
  if (!isToken(token)) return null;
  const device = await db
    .collection<DeviceRecord>('devices')
    .findOne({ _id: hashToken(token), userId, expiresAt: { $gt: new Date() } });
  return device ? { id: device._id, token } : null;
}

/*
 * Failed-sign-in limits are layered so that guessing stays slow without letting a stranger lock the
 * owner out:
 *  - a browser that has signed in before has its own small counter and ignores the shared ones;
 *  - other browsers are limited per address, per email + address, and, much higher, per email.
 * One address can never reach the per-email ceiling. A distributed attack can, which then blocks
 * only unfamiliar browsers; the recovery key still works for the real owner.
 *
 * Sign-up has to say when an email is taken, because there is no email delivery to answer that
 * privately. That makes it possible to test whether an address has an account, so it is throttled
 * hard per address (and per day) instead of pretending to hide it.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ action: string }> }) {
  try {
    checkOrigin(req);
    const { action } = await context.params;
    if (!['login', 'register', 'logout', 'recover'].includes(action))
      throw new ApiError(404, 'Not found.');
    const db = await getDb();
    if (action === 'logout') {
      const names = sessionCookieNames();
      for (const name of names) {
        const token = req.cookies.get(name)?.value;
        if (isToken(token))
          await db.collection<SessionRecord>('sessions').deleteOne({ _id: hashToken(token) });
      }
      const response = NextResponse.json({ ok: true });
      for (const name of names) response.cookies.set(name, '', cookieOptions(0));
      return response;
    }
    const input = credentials.safeParse(await readBody(req, 4096));
    if (!input.success) throw new ApiError(400, input.error.issues[0].message);
    const { email, password, remember, recovery } = input.data;
    const ip = clientIp(req);
    let user = await db.collection<UserRecord>('users').findOne({ email });
    let device = action === 'login' && user ? await knownDevice(db, req, user._id) : null;
    // Counters that only remember failures give the attempt back once it succeeds.
    const refunds: (() => Promise<void>)[] = [];
    if (device) {
      refunds.push(await rateLimit(`login:device:${device.id}`, 10, QUARTER_HOUR));
    } else {
      await rateLimit(`auth:ip:${ip}`, 40, QUARTER_HOUR);
      if (action === 'login') {
        refunds.push(await rateLimit(`login:pair:${email}:${ip}`, 10, QUARTER_HOUR));
        refunds.push(
          await rateLimit(
            `login:email:${email}`,
            50,
            QUARTER_HOUR,
            'Too many failed sign-ins for this account. Try again in 15 minutes, or reset your password with your recovery key.',
          ),
        );
      } else if (action === 'recover') {
        await rateLimit(`recover:pair:${email}:${ip}`, 10, QUARTER_HOUR);
      }
    }
    let recoveryKey: string | undefined;
    if (action === 'register') {
      await rateLimit(`auth:register:${email}`, 5, QUARTER_HOUR);
      await rateLimit(`register:${ip}`, 8, HOUR);
      await rateLimit(`register:day:${ip}`, 15, DAY);
      if (user)
        throw new ApiError(
          409,
          'Unable to create this account. Try signing in or using another email.',
        );
      await rateLimit(
        'register:site',
        SIGNUPS_PER_DAY,
        DAY,
        'New sign-ups are paused for today. Please try again tomorrow.',
      );
      recoveryKey = randomBytes(24).toString('hex');
      user = {
        _id: new ObjectId(),
        email,
        passwordHash: await hashPassword(password),
        recoveryHash: hashToken(recoveryKey),
        createdAt: new Date(),
      };
      try {
        await db.collection<UserRecord>('users').insertOne(user);
      } catch (e) {
        if (e instanceof MongoServerError && e.code === 11000)
          throw new ApiError(409, 'Unable to create this account. Try signing in.');
        throw e;
      }
    } else if (action === 'recover') {
      const matches = safeEqual(hashToken((recovery || '').trim()), user?.recoveryHash || '');
      if (!user || !recovery || !matches)
        throw new ApiError(401, 'Email or recovery key is incorrect.');
      recoveryKey = randomBytes(24).toString('hex');
      const updated = await db.collection<UserRecord>('users').updateOne(
        { _id: user._id, recoveryHash: user.recoveryHash },
        {
          $set: {
            passwordHash: await hashPassword(password),
            recoveryHash: hashToken(recoveryKey),
          },
        },
      );
      if (!updated.modifiedCount)
        throw new ApiError(401, 'This recovery key has already been used.');
      // A reset signs everyone else out, including browsers previously trusted for sign-in.
      await db.collection<SessionRecord>('sessions').deleteMany({ userId: user._id });
      await db.collection<DeviceRecord>('devices').deleteMany({ userId: user._id });
    } else {
      // Match the expensive hash check even for an unknown account.
      const hash =
        user?.passwordHash || '00000000000000000000000000000000:'.concat('00'.repeat(64));
      const valid = await verifyPassword(password, hash);
      if (!user || !valid) throw new ApiError(401, 'Email or password is incorrect.');
    }
    for (const refund of refunds) await refund();
    const token = randomBytes(32).toString('hex');
    const lifetime = remember ? 30 * 86400 : 12 * 3600;
    await db.collection<SessionRecord>('sessions').insertOne({
      _id: hashToken(token),
      userId: user!._id,
      expiresAt: new Date(Date.now() + lifetime * 1000),
    });
    const expiresAt = new Date(Date.now() + DEVICE_LIFETIME);
    if (device) {
      await db
        .collection<DeviceRecord>('devices')
        .updateOne({ _id: device.id }, { $set: { expiresAt } });
    } else {
      const deviceToken = randomBytes(32).toString('hex');
      device = { id: hashToken(deviceToken), token: deviceToken };
      await db
        .collection<DeviceRecord>('devices')
        .insertOne({ _id: device.id, userId: user!._id, expiresAt });
    }
    const response = NextResponse.json({ ok: true, recoveryKey });
    response.cookies.set(
      cookieName(SESSION_COOKIE),
      token,
      cookieOptions(remember ? lifetime : undefined),
    );
    // Retire the unprefixed cookie so only one session cookie remains.
    if (cookieName(SESSION_COOKIE) !== SESSION_COOKIE && req.cookies.has(SESSION_COOKIE))
      response.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
    response.cookies.set(
      cookieName(DEVICE_COOKIE),
      device.token,
      cookieOptions(DEVICE_LIFETIME / 1000),
    );
    return response;
  } catch (error) {
    return apiFailure(error);
  }
}
