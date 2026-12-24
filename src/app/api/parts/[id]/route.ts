import { MongoServerError } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, type PartRecord } from '@/lib/db';
import {
  apiFailure,
  ApiError,
  checkOrigin,
  rateLimit,
  readBody,
  requireUser,
} from '@/lib/security';
import {
  objectId,
  parsePart,
  parsePhoto,
  publicPart,
  photoStorage,
  withInventoryLock,
  storageLimitError,
  PHOTO_STORAGE_LIMIT,
} from '@/lib/parts-server';
export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const storedSize = (photo?: PartRecord['photo']) =>
  !photo ? 0 : Buffer.isBuffer(photo) ? photo.length : photo.length();

export async function PATCH(req: NextRequest, { params }: Context) {
  try {
    checkOrigin(req);
    const user = await requireUser();
    const _id = objectId((await params).id);
    const body = await readBody(req);
    const db = await getDb();
    const collection = db.collection<PartRecord>('parts');
    if (Object.hasOwn(body, 'delta')) {
      if (!Number.isSafeInteger(body.delta) || body.delta === 0 || Math.abs(body.delta) > 1_000_000)
        throw new ApiError(400, 'Enter a whole number between 1 and 1,000,000.');
      // Ten a second for a full minute: far beyond clicking, low enough to stop a script.
      await rateLimit(
        `stock:${user._id}`,
        600,
        60_000,
        'Too many stock changes. Wait a minute and try again.',
      );
      const part = await collection.findOneAndUpdate(
        {
          _id,
          ownerId: user._id,
          quantity: body.delta < 0 ? { $gte: -body.delta } : { $lte: 1_000_000 - body.delta },
        },
        { $inc: { quantity: body.delta }, $set: { updatedAt: new Date() } },
        { returnDocument: 'after', projection: { photo: 0 } },
      );
      if (!part) {
        if (!(await collection.findOne({ _id, ownerId: user._id }, { projection: { _id: 1 } })))
          throw new ApiError(404, 'Component not found.');
        throw new ApiError(
          409,
          'Not enough stock, or quantity would exceed 1,000,000. Refresh and try again.',
        );
      }
      return NextResponse.json({ part: publicPart(part) });
    }
    await rateLimit(
      `edit:${user._id}`,
      600,
      600_000,
      'Too many edits. Wait a few minutes and try again.',
    );
    const input = parsePart(body);
    // Metadata edits do not overwrite concurrent stock changes. Quantity is adjusted separately.
    const { quantity: _quantity, ...metadata } = input;
    const save = async (photo: Partial<PartRecord>) => {
      try {
        return await collection.findOneAndUpdate(
          { _id, ownerId: user._id },
          { $set: { ...metadata, ...photo, updatedAt: new Date() } },
          { returnDocument: 'after', projection: { photo: 0 } },
        );
      } catch (e) {
        if (e instanceof MongoServerError && e.code === 11000)
          throw new ApiError(409, 'This ID is already in your inventory.');
        throw e;
      }
    };
    let part;
    if (body.photo) {
      // Confirm ownership before doing any image work.
      if (!(await collection.findOne({ _id, ownerId: user._id }, { projection: { _id: 1 } })))
        throw new ApiError(404, 'Component not found.');
      await rateLimit(
        `photo:${user._id}`,
        60,
        600_000,
        'Too many new pictures. Wait a few minutes and try again.',
      );
      const photo = await parsePhoto(body.photo);
      part = await withInventoryLock(db, user._id, async () => {
        const old = await collection.findOne(
          { _id, ownerId: user._id },
          { projection: { photo: 1 } },
        );
        if (!old) return null;
        // A picture that is no bigger than the old one is always fine, even over the limit.
        const growth = photo.photo.length - storedSize(old.photo);
        if (growth > 0 && (await photoStorage(db, user._id)) + growth > PHOTO_STORAGE_LIMIT)
          throw storageLimitError();
        return save(photo);
      });
    } else part = await save({});
    if (!part) throw new ApiError(404, 'Component not found.');
    return NextResponse.json({ part: publicPart(part) });
  } catch (error) {
    return apiFailure(error);
  }
}
export async function DELETE(req: NextRequest, { params }: Context) {
  try {
    checkOrigin(req);
    const user = await requireUser();
    await rateLimit(
      `delete:${user._id}`,
      600,
      600_000,
      'Too many deletions. Wait a few minutes and try again.',
    );
    const result = await (
      await getDb()
    )
      .collection<PartRecord>('parts')
      .deleteOne({ _id: objectId((await params).id), ownerId: user._id });
    if (!result.deletedCount) throw new ApiError(404, 'Component not found.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiFailure(error);
  }
}
