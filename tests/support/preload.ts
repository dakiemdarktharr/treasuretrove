/**
 * Local testing only: loaded with `node --import` by tests/support/dev-server.ts so the real app
 * runs against an in-memory database. Nothing in src/ imports this, so a deployment cannot reach it.
 */
import { ensureIndexes } from '../../src/lib/db';
import { createFakeDb } from './fake-db';

if (process.env.VERCEL) throw new Error('The in-memory database is for local testing only.');
const { db } = createFakeDb();
global.treasureDb = ensureIndexes(db).then(() => db);
