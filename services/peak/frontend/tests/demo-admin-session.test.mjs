import test from 'node:test';
import assert from 'node:assert/strict';
import { clearDemoSession, createDemoSession, DEMO_ADMIN_CREDENTIALS, DEMO_ADMIN_SESSION_KEY, DEMO_SESSION_DURATION, readDemoSession, storeDemoSession } from '../src/demoAdminSession.js';

const now = Date.parse('2026-12-08T12:00:00Z');
function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

test('demo sign-in accepts the published username/password and rejects invalid values', () => {
  const session = createDemoSession(' admin ', DEMO_ADMIN_CREDENTIALS.password, now);
  assert.equal(session.username, 'admin');
  assert.equal(session.expiresAt, now + DEMO_SESSION_DURATION);
  for (const [username, password] of [['other', DEMO_ADMIN_CREDENTIALS.password], ['admin', 'wrong'], ['admin', ''], [null, DEMO_ADMIN_CREDENTIALS.password]]) assert.throws(() => createDemoSession(username, password, now), /incorrect/);
});

test('reload restores only a valid demo session, never the password or portal records', () => {
  const storage = memory(), session = createDemoSession('admin', DEMO_ADMIN_CREDENTIALS.password, now);
  storeDemoSession({ ...session, password: DEMO_ADMIN_CREDENTIALS.password, tenants: [{}] }, storage);
  const serialized = storage.getItem(DEMO_ADMIN_SESSION_KEY);
  assert.equal(serialized.includes(DEMO_ADMIN_CREDENTIALS.password), false);
  assert.equal(serialized.includes('tenants'), false);
  assert.deepEqual(readDemoSession(storage, now + 1000), session);
});

test('expiry boundary, malformed sessions and unavailable storage show sign-in again', () => {
  const storage = memory(), session = createDemoSession('admin', DEMO_ADMIN_CREDENTIALS.password, now);
  storeDemoSession(session, storage);
  assert.equal(readDemoSession(storage, session.expiresAt), null);
  assert.equal(readDemoSession(storage, now - 1), null);
  for (const value of ['bad JSON', 'null', JSON.stringify({ ...session, expiresAt: String(session.expiresAt) }), JSON.stringify({ ...session, username: 'other' }), JSON.stringify({ ...session, expiresAt: session.expiresAt + 1 })]) {
    storage.setItem(DEMO_ADMIN_SESSION_KEY, value); assert.equal(readDemoSession(storage, now), null);
  }
  assert.equal(readDemoSession({ getItem: () => { throw Error('blocked'); } }, now), null);
});

test('sign-out clears only the demo session, retaining configurations and invitations', () => {
  const storage = memory();
  storeDemoSession(createDemoSession('admin', DEMO_ADMIN_CREDENTIALS.password, now), storage);
  storage.setItem('peak-admin-portal-preview-v1', 'saved configuration');
  clearDemoSession(storage);
  assert.equal(readDemoSession(storage, now), null);
  assert.equal(storage.getItem('peak-admin-portal-preview-v1'), 'saved configuration');
  assert.doesNotThrow(() => clearDemoSession({ removeItem: () => { throw Error('blocked'); } }));
});
