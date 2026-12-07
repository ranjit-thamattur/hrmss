import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_INVITATIONS_KEY, createAdminInvitation, invitationEmail, invitationIdFromHash, invitationPreviewUrl, invitationState, readAdminInvitations, saveAdminInvitation, validateInviteRecipient } from '../src/adminInvitation.js';

const client = { id: 'group-meridian', name: 'Meridian', code: 'MRD', domain: 'meridian', appName: 'Meridian People', accent: '#24785f', logo: '', setupToken: 'never-export', password: 'never-export', setupData: { private: 'never-export' } };
const recipient = { name: 'Meridian Admin', email: 'admin@example.com', mobile: '+919000000001' };
const now = Date.parse('2026-12-04T06:00:00Z');
const make = (id = 'test-invite-0001', group = client) => createAdminInvitation(group, recipient, 48, now, id);
function storage() { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; }

test('invitation contains provided recipient and public branding, with no authentication or company records', () => {
  const invitation = make();
  assert.deepEqual(invitation.recipient, recipient);
  assert.equal(invitation.client.name, 'Meridian');
  assert.equal(invitation.backendConnected, false);
  assert.equal(JSON.stringify(invitation).includes('never-export'), false);
  assert.equal(invitation.expiresAt, '2026-12-06T06:00:00.000Z');
  assert.throws(() => createAdminInvitation(client, { name: 'A', email: 'bad' }, 48, now, 'test-invite-0001'));
  assert.throws(() => createAdminInvitation(client, recipient, 3, now, 'test-invite-0001'));
});

test('links contain only an opaque invitation id and work with the current frontend base path', () => {
  const link = invitationPreviewUrl('test-invite-0001', 'http://127.0.0.1:5173/demo/?token=secret#old');
  assert.equal(link, 'http://127.0.0.1:5173/demo/#admin-setup=test-invite-0001');
  assert.equal(invitationIdFromHash(new URL(link).hash), 'test-invite-0001');
  assert.equal(invitationIdFromHash('#other'), null);
  assert.equal(invitationIdFromHash('#admin-setup=invalid/route'), '');
  assert.throws(() => invitationPreviewUrl('../bad', 'http://localhost'));
  assert.throws(() => invitationPreviewUrl(undefined, 'http://localhost'));
});

test('separate groups and invitation states survive storage without leaking between clients', () => {
  const store = storage();
  saveAdminInvitation(make(), store);
  saveAdminInvitation(make('test-invite-0002', { ...client, id: 'group-atlas', code: 'ARC' }), store);
  saveAdminInvitation({ ...make(), status: 'revoked' }, store);
  const items = readAdminInvitations(store);
  assert.equal(items.length, 2);
  assert.equal(items.find(item => item.client.id === 'group-meridian').status, 'revoked');
  assert.equal(items.find(item => item.client.id === 'group-atlas').status, 'prepared');
  assert.throws(() => saveAdminInvitation({ ...make(), client: { ...make().client, id: 'other-group' } }, store));
});

test('expiry boundaries, revocation and preview completion do not count as authentication', () => {
  const invitation = make();
  assert.equal(invitationState(null, now), 'missing');
  assert.equal(invitationState(invitation, now), 'prepared');
  assert.equal(invitationState(invitation, Date.parse(invitation.expiresAt)), 'expired');
  assert.equal(invitationState({ ...invitation, status: 'revoked' }, now), 'revoked');
  assert.equal(invitationState({ ...invitation, status: 'preview-complete' }, now), 'preview-complete');
});

test('malformed and unavailable storage fails visibly without overwriting existing records', () => {
  const store = storage();
  store.setItem(ADMIN_INVITATIONS_KEY, '{bad json');
  assert.throws(() => readAdminInvitations(store));
  assert.throws(() => saveAdminInvitation(make(), store));
  assert.equal(store.getItem(ADMIN_INVITATIONS_KEY), '{bad json');
  store.setItem(ADMIN_INVITATIONS_KEY, JSON.stringify({ schemaVersion: 1, items: [{ ...make(), recipient: { name: 4 } }] }));
  assert.throws(() => readAdminInvitations(store));
  assert.throws(() => saveAdminInvitation(make(), { getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } }));
});

test('recipient mobile is optional for invitation but required for setup completion', () => {
  assert.equal(validateInviteRecipient({ ...recipient, mobile: '' }), '');
  assert.notEqual(validateInviteRecipient({ ...recipient, mobile: '' }, true), '');
  assert.notEqual(validateInviteRecipient({ ...recipient, mobile: 'invalid' }, true), '');
  assert.equal(validateInviteRecipient(recipient, true), '');
});

test('downloaded email identifies the recipient and makes its local preview limitations explicit', () => {
  const text = invitationEmail(make(), 'http://127.0.0.1:5173/#admin-setup=test-invite-0001');
  assert.match(text, /To: admin@example.com/);
  assert.match(text, /Meridian/);
  assert.match(text, /No email has been sent and no account has been created/);
  assert.match(text, /admin-setup=test-invite-0001/);
});
