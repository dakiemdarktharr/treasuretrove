import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import sharp from 'sharp';
import type { createFakeDb } from './fake-db';

export const dataUrl = (bytes: Buffer, label = 'png') =>
  `data:image/${label};base64,${bytes.toString('base64')}`;
const square = (side = 16) =>
  sharp({ create: { width: side, height: side, channels: 3, background: '#a63' } });
export const smallPng = () => square().png().toBuffer();
export const noiseJpeg = (side: number) =>
  sharp(randomBytes(side * side * 3), { raw: { width: side, height: side, channels: 3 } })
    .jpeg({ quality: 85 })
    .withExif({ IFD0: { Copyright: 'private-owner-name' } })
    .toBuffer();
export const otherFormats = async () => ({
  svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'),
  gif: await square().gif().toBuffer(),
  tiff: await square().tiff().toBuffer(),
});
export const part = async (partId: string, extra: Record<string, unknown> = {}) => ({
  partId,
  quantity: 5,
  photo: dataUrl(await smallPng()),
  ...extra,
});

/** Documents as they were written before this change: no extra fields, any picture size. */
export async function seedParts(
  fake: ReturnType<typeof createFakeDb>,
  ownerId: ObjectId,
  count: number,
  photoBytes = 100,
) {
  const photo = Buffer.alloc(photoBytes, 1);
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const _id = new ObjectId();
    ids.push(_id.toHexString());
    await fake.collection('parts').insertOne({
      _id,
      ownerId,
      partId: `OLD-${i}`,
      partKey: `old${i}`,
      quantity: 3,
      name: '',
      type: '',
      usage: '',
      group: 'Power & regulation',
      location: '',
      notes: '',
      photo,
      photoVersion: 'v1',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  return ids;
}
export const userId = async (fake: ReturnType<typeof createFakeDb>, email: string) =>
  (await fake.collection('users').findOne({ email }))!._id as ObjectId;
