import sharp from 'sharp';
import { MongoServerError, ObjectId, type Db } from 'mongodb';
import { randomUUID } from 'node:crypto';
import { ApiError } from './security';
import { normalizeId, suggestGroup, resolveGroup } from './inventory';
import { partSchema } from './part-schema';
import type { LockRecord, PartRecord } from './db';

export const PART_LIMIT = 500;
export const PHOTO_STORAGE_LIMIT = 60 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 300 * 1024;
const UPLOAD_MAX_BYTES = 2_000_000;

export const partLimitError = () =>
  new ApiError(
    409,
    `Your inventory is full (${PART_LIMIT} components). Delete one before adding another.`,
  );
export const storageLimitError = () =>
  new ApiError(
    413,
    `Your picture storage is full (${PHOTO_STORAGE_LIMIT / 1024 / 1024} MB). Delete a component you no longer need, or use a smaller picture.`,
  );

/** Total stored picture bytes, read from the pictures themselves so old documents count too. */
export async function photoStorage(db: Db, ownerId: ObjectId) {
  const [total] = await db
    .collection<PartRecord>('parts')
    .aggregate<{ bytes: number }>([
      { $match: { ownerId } },
      { $group: { _id: null, bytes: { $sum: { $binarySize: '$photo' } } } },
    ])
    .toArray();
  return total?.bytes || 0;
}

/**
 * Runs one quota-changing write at a time per account, across server instances, so parallel
 * requests cannot all pass the same "is there room?" check. An abandoned lock expires.
 */
export async function withInventoryLock<T>(db: Db, ownerId: ObjectId, run: () => Promise<T>) {
  const locks = db.collection<LockRecord>('locks');
  const _id = `inventory:${ownerId.toHexString()}`;
  const token = randomUUID();
  const deadline = Date.now() + 8000;
  for (;;) {
    const now = Date.now();
    try {
      // Takes a free or expired lock. A held lock makes the upsert collide on `_id`.
      await locks.updateOne(
        { _id, expiresAt: { $lte: new Date(now) } },
        { $set: { token, expiresAt: new Date(now + 15_000) } },
        { upsert: true },
      );
      break;
    } catch (e) {
      if (!(e instanceof MongoServerError && e.code === 11000)) throw e;
    }
    if (now > deadline)
      throw new ApiError(429, 'Your last save is still finishing. Try again in a moment.');
    await new Promise((resolve) => setTimeout(resolve, 15 + Math.random() * 35));
  }
  try {
    return await run();
  } finally {
    await locks.deleteOne({ _id, token });
  }
}

export const publicPart = (p: PartRecord) => ({
  id: p._id.toHexString(),
  partId: p.partId,
  name: p.name,
  type: p.type,
  usage: p.usage,
  group: resolveGroup(p.group, p.usage, p.type, p.partId),
  location: p.location,
  notes: p.notes,
  quantity: p.quantity,
  photoVersion: p.photoVersion,
  updatedAt: p.updatedAt.toISOString(),
});
export function objectId(value: string) {
  if (!/^[0-9a-f]{24}$/i.test(value)) throw new ApiError(404, 'Component not found.');
  return new ObjectId(value);
}
export function parsePart(body: unknown) {
  const parsed = partSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
  const data = parsed.data;
  return {
    ...data,
    partKey: normalizeId(data.partId),
    group: data.group || suggestGroup(data.usage, data.type, data.partId),
  };
}
function sniffImage(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP')
    return 'webp';
}
// [longest side, WebP quality], tried in order until the picture fits PHOTO_MAX_BYTES.
const ENCODINGS = [
  [1200, 82],
  [1200, 72],
  [1000, 68],
  [900, 60],
  [720, 55],
  [600, 50],
  [480, 45],
  [360, 40],
  [240, 35],
] as const;

export async function parsePhoto(photo: unknown) {
  const header =
    typeof photo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.exec(photo)?.[0];
  if (!header) throw new ApiError(400, 'Add a JPG, PNG or WebP picture.');
  const tooLarge = () => new ApiError(413, 'Use a picture smaller than 2 MB.');
  const unreadable = () =>
    new ApiError(400, 'This picture could not be read. Try a smaller JPG, PNG or WebP.');
  const text = (photo as string).slice(header.length);
  if (text.length > Math.ceil(UPLOAD_MAX_BYTES / 3) * 4) throw tooLarge();
  const buffer = Buffer.from(text, 'base64');
  // Node skips invalid characters, so only an exact round trip is real base64.
  if (!text || buffer.toString('base64') !== text) throw unreadable();
  if (buffer.length > UPLOAD_MAX_BYTES) throw tooLarge();
  // The label is chosen by the sender. Only the bytes decide which decoder may run.
  const format = sniffImage(buffer);
  if (!format) throw new ApiError(400, 'Add a JPG, PNG or WebP picture.');
  try {
    const source = sharp(buffer, { limitInputPixels: 25_000_000 });
    if ((await source.metadata()).format !== format) throw new Error('Format mismatch');
    const { data, info } = await source
      .rotate()
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const raw = { width: info.width, height: info.height, channels: info.channels };
    for (const [side, quality] of ENCODINGS) {
      // Re-encoding from raw pixels leaves EXIF, GPS and other metadata behind.
      const result = await sharp(data, { raw })
        .resize(side, side, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      if (result.length <= PHOTO_MAX_BYTES) return { photo: result, photoVersion: randomUUID() };
    }
    throw new Error('Too large');
  } catch {
    throw unreadable();
  }
}
