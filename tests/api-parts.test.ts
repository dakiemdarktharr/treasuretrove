import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { Client, freshDb, advance } from './support/harness';
import {
  dataUrl,
  noiseJpeg,
  otherFormats,
  part,
  seedParts,
  smallPng,
  userId,
} from './support/fixtures';
import { PHOTO_MAX_BYTES, PHOTO_STORAGE_LIMIT } from '../src/lib/parts-server';

async function signedIn(email = 'owner@example.com') {
  const fake = await freshDb();
  const client = new Client();
  assert.equal((await client.register(email)).status, 200);
  return { fake, client, ownerId: await userId(fake, email) };
}

test('anonymous callers get 401 on every part route', async () => {
  await freshDb();
  const anonymous = new Client();
  const id = 'a'.repeat(24);
  for (const reply of [
    await anonymous.list(),
    await anonymous.create(await part('X1')),
    await anonymous.patch(id, { delta: 1 }),
    await anonymous.remove(id),
    await anonymous.picture(id),
  ])
    assert.equal(reply.status, 401);
});

test('one account cannot see or change another account’s parts', async () => {
  const { client: owner } = await signedIn();
  const created = await owner.create(await part('NE555'));
  assert.equal(created.status, 201);
  const id = created.body.part.id;
  const other = new Client();
  await other.register('other@example.com');
  assert.deepEqual((await other.list()).body.parts, []);
  assert.equal((await other.picture(id)).status, 404);
  assert.equal((await other.patch(id, { delta: 1 })).status, 404);
  assert.equal((await other.patch(id, { partId: 'MINE', quantity: 0 })).status, 404);
  const replace = { partId: 'MINE', quantity: 0, photo: dataUrl(await smallPng()) };
  assert.equal((await other.patch(id, replace)).status, 404);
  assert.equal((await other.remove(id)).status, 404);
  const mine = await owner.list();
  assert.deepEqual(mine.body.limit, { parts: 500 });
  assert.equal(mine.body.parts[0].partId, 'NE555');
  assert.equal(mine.body.parts[0].quantity, 5);
  assert.equal((await owner.picture(id)).status, 200);
});

test('null, malformed, foreign and missing origins are refused with 403', async () => {
  const { client } = await signedIn();
  for (const origin of ['null', 'not a url', 'https://evil.example', null]) {
    assert.equal((await client.create(await part('A1'), origin)).status, 403, String(origin));
    assert.equal((await client.patch('a'.repeat(24), { delta: 1 }, origin)).status, 403);
    assert.equal((await client.remove('a'.repeat(24), origin)).status, 403);
    assert.equal((await client.auth('logout', {}, origin)).status, 403);
  }
});

test('the 500-part cap holds against a parallel burst', async () => {
  const { fake, client, ownerId } = await signedIn();
  await seedParts(fake, ownerId, 497);
  const body = await part('NEW');
  const replies = await Promise.all(
    Array.from({ length: 12 }, (_, i) => client.create({ ...body, partId: `NEW-${i}` })),
  );
  assert.equal(replies.filter((r) => r.status === 201).length, 3);
  assert.equal(replies.filter((r) => r.status === 409).length, 9);
  assert.match(replies.find((r) => r.status === 409)!.body.error, /inventory is full/);
  assert.equal(await fake.collection('parts').countDocuments({ ownerId }), 500);
  assert.equal(await fake.collection('locks').countDocuments(), 0);
});

test('the picture storage cap holds against a parallel burst', async () => {
  const { fake, client, ownerId } = await signedIn();
  const body = await part('NEW');
  const stored = (await client.create(body)).body.part.id;
  const size = (await (await client.picture(stored)).response.arrayBuffer()).byteLength;
  // Leave room for exactly two more pictures of this size.
  await seedParts(fake, ownerId, 1, PHOTO_STORAGE_LIMIT - size * 3);
  const replies = await Promise.all(
    Array.from({ length: 8 }, (_, i) => client.create({ ...body, partId: `NEW-${i}` })),
  );
  assert.equal(replies.filter((r) => r.status === 201).length, 2);
  assert.equal(replies.filter((r) => r.status === 413).length, 6);
});

test('old over-limit inventories stay readable, editable and deletable', async () => {
  const { fake, client, ownerId } = await signedIn();
  const ids = await seedParts(fake, ownerId, 501, 400_000);
  assert.equal((await client.list()).body.parts.length, 501);
  assert.equal((await client.picture(ids[0])).status, 200);
  assert.equal((await client.patch(ids[0], { delta: 2 })).body.part.quantity, 5);
  const edit = { partId: 'OLD-0', quantity: 0, name: 'Renamed' };
  assert.equal((await client.patch(ids[0], edit)).body.part.name, 'Renamed');
  // A smaller replacement picture is allowed even though storage is far over the limit.
  const replaced = await client.patch(ids[0], { ...edit, photo: dataUrl(await smallPng()) });
  assert.equal(replaced.status, 200);
  assert.notEqual(replaced.body.part.photoVersion, 'v1');
  assert.equal((await client.create(await part('MORE'))).status, 409);
  assert.equal((await client.remove(ids[1])).status, 200);
});

test('a bigger replacement picture is refused when storage is full', async () => {
  const { fake, client, ownerId } = await signedIn();
  const id = (await client.create(await part('A'))).body.part.id;
  await seedParts(fake, ownerId, 1, PHOTO_STORAGE_LIMIT);
  const reply = await client.patch(id, {
    partId: 'A',
    quantity: 0,
    photo: dataUrl(await noiseJpeg(600), 'jpeg'),
  });
  assert.equal(reply.status, 413);
  assert.match(reply.body.error, /storage is full/);
});

test('large pictures are stepped down to WebP under the ceiling without metadata', async () => {
  const { client } = await signedIn();
  const input = await noiseJpeg(1200);
  assert.ok((await sharp(input).metadata()).exif);
  assert.ok(input.length > PHOTO_MAX_BYTES && input.length < 2_000_000, String(input.length));
  const created = await client.create(await part('BIG', { photo: dataUrl(input, 'jpeg') }));
  assert.equal(created.status, 201);
  const reply = await client.picture(created.body.part.id);
  const output = Buffer.from(await reply.response.arrayBuffer());
  const info = await sharp(output).metadata();
  assert.equal(info.format, 'webp');
  assert.ok(output.length <= PHOTO_MAX_BYTES);
  assert.equal(info.exif, undefined);
});

test('uploads are judged by their bytes, not their label', async () => {
  const { client } = await signedIn();
  for (const [name, bytes] of Object.entries(await otherFormats()))
    for (const label of ['png', 'jpeg', 'webp']) {
      const reply = await client.create(await part(name, { photo: dataUrl(bytes, label) }));
      assert.equal(reply.status, 400, `${name} as ${label}`);
    }
  const png = dataUrl(await smallPng());
  for (const photo of [
    png.slice(0, 40) + ' \n' + png.slice(40),
    `${png}!!!`,
    'data:image/png;base64,',
    dataUrl(Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])),
    'data:image/svg+xml;base64,PHN2Zy8+',
    { $ne: null },
  ])
    assert.equal((await client.create(await part('BAD', { photo }))).status, 400);
  const huge = dataUrl(Buffer.alloc(2_000_001, 1));
  assert.equal((await client.create(await part('HUGE', { photo: huge }))).status, 413);
});

test('fast clicking is never limited, a script eventually is', async () => {
  const { client } = await signedIn();
  const id = (await client.create(await part('A', { quantity: 0 }))).body.part.id;
  for (let i = 0; i < 600; i++) assert.equal((await client.patch(id, { delta: 1 })).status, 200);
  assert.equal((await client.patch(id, { delta: 1 })).status, 429);
  advance(60_000);
  assert.equal((await client.patch(id, { delta: 1 })).status, 200);
});

test('repeated picture replacement is limited', async () => {
  const { client } = await signedIn();
  const body = await part('A');
  const id = (await client.create(body)).body.part.id;
  for (let i = 0; i < 60; i++) assert.equal((await client.patch(id, body)).status, 200);
  assert.equal((await client.patch(id, body)).status, 429);
  assert.equal((await client.patch(id, { partId: 'A', quantity: 0 })).status, 200);
});

test('query operators in request bodies are rejected', async () => {
  const { client } = await signedIn();
  const id = (await client.create(await part('A'))).body.part.id;
  assert.equal((await client.patch(id, { delta: { $gt: 0 } })).status, 400);
  assert.equal((await client.patch(id, { partId: { $ne: 1 }, quantity: 0 })).status, 400);
  const extra = { partId: 'A', quantity: 0, ownerId: 'b'.repeat(24) };
  assert.equal((await client.patch(id, extra)).status, 200);
  assert.equal((await client.list()).body.parts.length, 1);
  const login = await new Client().auth('login', { email: { $ne: null }, password: { $ne: 1 } });
  assert.equal(login.status, 400);
});
