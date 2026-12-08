// PUBLIC DEMO CREDENTIALS, intentionally shipped in the browser bundle.
// This is a UI gate only. It does not protect S3/API endpoints or replace Cognito.
export const DEMO_ADMIN_CREDENTIALS = Object.freeze({ username: 'admin', password: 'PeakDemo@123' });
export const DEMO_ADMIN_SESSION_KEY = 'peak-admin-demo-session-v1';
export const DEMO_SESSION_DURATION = 8 * 60 * 60 * 1000;

export function createDemoSession(username, password, now = Date.now()) {
  if (typeof username !== 'string' || username.trim() !== DEMO_ADMIN_CREDENTIALS.username || password !== DEMO_ADMIN_CREDENTIALS.password) {
    throw new Error('The username or password is incorrect. Please try again.');
  }
  return { version: 1, username: DEMO_ADMIN_CREDENTIALS.username, issuedAt: now, expiresAt: now + DEMO_SESSION_DURATION };
}

export function readDemoSession(storage, now = Date.now()) {
  try {
    const session = JSON.parse((storage ?? globalThis.sessionStorage).getItem(DEMO_ADMIN_SESSION_KEY) || 'null');
    if (session?.version !== 1 || session.username !== DEMO_ADMIN_CREDENTIALS.username || !Number.isFinite(session.issuedAt) ||
      !Number.isFinite(session.expiresAt) || session.issuedAt > now || session.expiresAt - session.issuedAt !== DEMO_SESSION_DURATION || session.expiresAt <= now) return null;
    return session;
  } catch { return null; }
}

export function storeDemoSession(session, storage = globalThis.sessionStorage) {
  // Never store the submitted password, credentials object, or portal/S3 records.
  storage.setItem(DEMO_ADMIN_SESSION_KEY, JSON.stringify({ version: session.version, username: session.username, issuedAt: session.issuedAt, expiresAt: session.expiresAt }));
}

export function clearDemoSession(storage) {
  try { (storage ?? globalThis.sessionStorage).removeItem(DEMO_ADMIN_SESSION_KEY); } catch { /* In-memory state still signs out. */ }
}
