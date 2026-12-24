/**
 * An in-memory stand-in for the MongoDB `Db`, covering only what the app uses. Operations are
 * atomic (each runs to completion after one scheduling tick, like a single document write on a
 * server), unique indexes raise the driver's own duplicate-key error, and anything unsupported
 * throws instead of silently passing.
 */
import { Binary, MongoServerError, ObjectId, type Db } from 'mongodb';

type Doc = Record<string, any>;

const clone = (value: any): any => {
  if (value instanceof ObjectId) return new ObjectId(value.toHexString());
  if (value instanceof Binary) return new Binary(Buffer.from(value.buffer), value.sub_type);
  // The driver stores Buffers as BSON binary and reads them back as Binary.
  if (Buffer.isBuffer(value)) return new Binary(Buffer.from(value));
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, clone(v)]),
    );
  return value;
};
const comparable = (value: any) =>
  value instanceof ObjectId ? value.toHexString() : value instanceof Date ? value.getTime() : value;
const isOperators = (value: any) =>
  !!value && typeof value === 'object' && Object.keys(value).some((k) => k.startsWith('$'));

function matches(doc: Doc, filter: Doc): boolean {
  return Object.entries(filter).every(([field, expected]) => {
    if (field.startsWith('$')) throw new Error(`Unsupported query operator ${field}`);
    const actual = comparable(doc[field]);
    if (!isOperators(expected)) return actual === comparable(expected);
    return Object.entries(expected).every(([operator, raw]) => {
      const limit = comparable(raw) as any;
      if (actual === undefined) return false;
      if (operator === '$gt') return actual > limit;
      if (operator === '$gte') return actual >= limit;
      if (operator === '$lt') return actual < limit;
      if (operator === '$lte') return actual <= limit;
      throw new Error(`Unsupported query operator ${operator}`);
    });
  });
}
function project(doc: Doc, projection?: Record<string, 0 | 1>) {
  const copy = clone(doc) as Doc;
  if (!projection) return copy;
  const entries = Object.entries(projection);
  if (entries.every(([, v]) => v === 0)) {
    for (const [key] of entries) delete copy[key];
    return copy;
  }
  return Object.fromEntries(
    ['_id', ...entries.map(([k]) => k)].filter((k) => k in copy).map((k) => [k, copy[k]]),
  );
}
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const duplicate = () => new MongoServerError({ message: 'E11000 duplicate key', code: 11000 });

class Collection {
  docs: Doc[] = [];
  private unique: string[][] = [['_id']];

  async createIndex(keys: Doc, options: { unique?: boolean } = {}) {
    if (options.unique) this.unique.push(Object.keys(keys));
    return Object.keys(keys).join('_');
  }
  private assertUnique(candidate: Doc, ignore?: Doc) {
    for (const fields of this.unique) {
      const clash = this.docs.some(
        (doc) =>
          doc !== ignore && fields.every((f) => comparable(doc[f]) === comparable(candidate[f])),
      );
      if (clash) throw duplicate();
    }
  }
  private add(doc: Doc) {
    const stored = clone(doc);
    stored._id ??= new ObjectId();
    this.assertUnique(stored);
    this.docs.push(stored);
    return stored;
  }
  private apply(doc: Doc, update: Doc, inserting: boolean) {
    const next = clone(doc) as Doc;
    for (const [operator, fields] of Object.entries(update as Record<string, Doc>)) {
      if (operator === '$set') Object.assign(next, clone(fields));
      else if (operator === '$inc')
        for (const [k, v] of Object.entries(fields)) next[k] = (next[k] || 0) + (v as number);
      else if (operator === '$setOnInsert') {
        if (inserting) Object.assign(next, clone(fields));
      } else throw new Error(`Unsupported update operator ${operator}`);
    }
    return next;
  }
  private write(filter: Doc, update: Doc, upsert = false) {
    const index = this.docs.findIndex((doc) => matches(doc, filter));
    if (index >= 0) {
      const before = this.docs[index];
      const after = this.apply(before, update, false);
      this.assertUnique(after, before);
      this.docs[index] = after;
      return { before, after, upserted: false };
    }
    if (!upsert) return null;
    const seed = Object.fromEntries(Object.entries(filter).filter(([, v]) => !isOperators(v)));
    return { before: null, after: this.add(this.apply(seed, update, true)), upserted: true };
  }
  async insertOne(doc: Doc) {
    await tick();
    return { acknowledged: true, insertedId: this.add(doc)._id };
  }
  async findOne(filter: Doc = {}, options: { projection?: Record<string, 0 | 1> } = {}) {
    await tick();
    const found = this.docs.find((doc) => matches(doc, filter));
    return found ? project(found, options.projection) : null;
  }
  find(filter: Doc = {}, options: { projection?: Record<string, 0 | 1> } = {}) {
    let order: [string, number][] = [];
    const cursor = {
      sort: (spec: Record<string, number>) => {
        order = Object.entries(spec);
        return cursor;
      },
      toArray: async () => {
        await tick();
        const found = this.docs.filter((doc) => matches(doc, filter));
        found.sort((a, b) => {
          for (const [field, direction] of order) {
            const [x, y] = [comparable(a[field]), comparable(b[field])];
            if (x !== y) return (x < y ? -1 : 1) * direction;
          }
          return 0;
        });
        return found.map((doc) => project(doc, options.projection));
      },
    };
    return cursor;
  }
  async countDocuments(filter: Doc = {}) {
    await tick();
    return this.docs.filter((doc) => matches(doc, filter)).length;
  }
  async updateOne(filter: Doc, update: Doc, options: { upsert?: boolean } = {}) {
    await tick();
    const result = this.write(filter, update, options.upsert);
    return {
      matchedCount: result && !result.upserted ? 1 : 0,
      modifiedCount: result && !result.upserted ? 1 : 0,
      upsertedCount: result?.upserted ? 1 : 0,
    };
  }
  async findOneAndUpdate(
    filter: Doc,
    update: Doc,
    options: {
      upsert?: boolean;
      returnDocument?: 'before' | 'after';
      projection?: Record<string, 0 | 1>;
    } = {},
  ) {
    await tick();
    const result = this.write(filter, update, options.upsert);
    const doc = options.returnDocument === 'after' ? result?.after : result?.before;
    return doc ? project(doc, options.projection) : null;
  }
  async deleteOne(filter: Doc) {
    await tick();
    const index = this.docs.findIndex((doc) => matches(doc, filter));
    if (index >= 0) this.docs.splice(index, 1);
    return { deletedCount: index >= 0 ? 1 : 0 };
  }
  async deleteMany(filter: Doc) {
    await tick();
    const before = this.docs.length;
    this.docs = this.docs.filter((doc) => !matches(doc, filter));
    return { deletedCount: before - this.docs.length };
  }
  /** Only `[$match, $group: {_id: null, x: {$sum: {$binarySize}}}]`. */
  aggregate(pipeline: Doc[]) {
    return {
      toArray: async () => {
        await tick();
        const [{ $match }, { $group }] = pipeline;
        const { _id, ...sums } = $group;
        if (pipeline.length !== 2 || _id !== null) throw new Error('Unsupported pipeline');
        const found = this.docs.filter((doc) => matches(doc, $match));
        if (!found.length) return [];
        const out: Doc = { _id: null };
        for (const [name, spec] of Object.entries<any>(sums)) {
          const field = spec.$sum?.$binarySize?.slice(1);
          if (!field) throw new Error('Unsupported accumulator');
          out[name] = found.reduce((n, doc) => n + (doc[field]?.length() || 0), 0);
        }
        return [out];
      },
    };
  }
}

export function createFakeDb() {
  const collections = new Map<string, Collection>();
  const collection = (name: string) => {
    let found = collections.get(name);
    if (!found) collections.set(name, (found = new Collection()));
    return found;
  };
  return { db: { collection } as unknown as Db, collection };
}
