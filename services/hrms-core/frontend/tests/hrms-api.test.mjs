import test from 'node:test';
import assert from 'node:assert/strict';
import { apiSettings, request, signIn, submitSetup, wizardStepFor, summarise, ApiError } from '../src/hrmsApi.js';

const settings = { enabled: true, baseUrl: 'http://api.test' };
const reply = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });

test('the API stays off unless configured', () => {
  assert.equal(apiSettings({}, {}).enabled, false);
  assert.equal(apiSettings({ hrmsApi: { enabled: true, baseUrl: 'https://x/' } }, {}).baseUrl, 'https://x');
  assert.equal(apiSettings({}, { VITE_HRMS_API: 'on' }).enabled, true);
});

test('the final submit sends one request with the wizard export and the token', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ saved: false, errors: [], created: { outlets: 2 }, message: 'Check passed.' }) }; };
  const out = await submitSetup({ format: 'peak-hrms.setup-preview' }, { token: 't1', settings, fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://api.test/api/setup/wizard/submit?dry_run=true');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer t1');
  assert.equal(JSON.parse(calls[0].init.body).format, 'peak-hrms.setup-preview');
  assert.equal(summarise(out), 'Check passed. New: 2 outlets.');
  assert.equal(summarise({ message: 'Saved 1 new record(s).', created: { 'legal-entities': 1 }, already_saved: { outlets: 10 } }), 'Saved 1 new record(s). New: 1 legal entities. Already on the server: 10 outlets.');
  await submitSetup({}, { token: 't1', settings, fetchImpl, save: true });
  assert.match(calls[1].url, /dry_run=false$/);
});

test('a 422 with per-step errors is returned, not thrown; other failures become readable errors', async () => {
  const body = { saved: false, errors: [{ step: 'Outlets', item: 'HSL', message: 'unknown category' }], left_for_client: [], created: {} };
  const out = await submitSetup({}, { token: 't', settings, fetchImpl: reply(422, body), save: true });
  assert.equal(out.errors[0].item, 'HSL');
  assert.equal(wizardStepFor(out.errors[0].step), 2);
  assert.equal(wizardStepFor('Employees'), 9);
  await assert.rejects(request('/api/x', { token: 't', settings, fetchImpl: reply(403, { detail: 'no' }) }), e => e instanceof ApiError && /not allowed/.test(e.message));
  await assert.rejects(request('/api/x', { token: 't', settings, fetchImpl: async () => { throw new Error('down'); } }), e => e.status === 0);
});

test('sign-in returns the token', async () => {
  const token = await signIn('a@b.test', 'pw', { settings, fetchImpl: reply(200, { token: 'jwt' }) });
  assert.equal(token, 'jwt');
  await assert.rejects(signIn('a@b.test', 'pw', { settings, fetchImpl: reply(200, { challenge: 'NEW_PASSWORD_REQUIRED' }) }), /new password/);
});

test('a rejected login explains incorrect credentials, while a protected-request 401 remains a session expiry', async () => {
  await assert.rejects(signIn('demo@example.test', 'wrong', { settings, fetchImpl: reply(401, { detail: 'Unauthorised' }) }), error => error instanceof ApiError && error.status === 401 && error.message === 'Email or password is wrong.');
  await assert.rejects(request('/api/setup/review', { token: 'expired', settings, fetchImpl: reply(401, {}) }), error => error instanceof ApiError && /Sign-in expired or missing/.test(error.message));
  await assert.rejects(signIn('demo@example.test', 'wrong', { settings, fetchImpl: reply(500, { detail: 'Test server failure' }) }), error => error.status === 500 && error.message === 'Test server failure');
});

test('the saved tree read back from the server is counted and flattened at any depth', async () => {
  const { countTree, treeLines } = await import('../src/hrmsApi.js');
  const structure = { legal_entities: [{ code: 'G', name: 'Group', outlets: [], entities: [
    { code: 'A', name: 'A Pvt Ltd', entities: [], outlets: [{ code: 'H', name: 'Hotel', site: 'S1', inside: [{ code: 'C', name: 'Cafe', site: 'S1', inside: [] }] }] },
    { code: 'B', name: 'B LLP', entities: [], outlets: [{ code: 'K', name: 'Kitchen', site: 'S1', inside: [] }, { code: 'R', name: 'Rest', site: 'S2', inside: [] }] }] }] };
  assert.deepEqual(countTree(structure), { companies: 3, outlets: 4, sites: 2 });
  const lines = treeLines(structure);
  assert.equal(lines.length, 7);
  assert.deepEqual(lines.find(l => l.code === 'C'), { depth: 3, kind: 'outlet', code: 'C', name: 'Cafe', site: 'S1' });
  assert.deepEqual(countTree(undefined), { companies: 0, outlets: 0, sites: 0 });
});

test('PEAKHRMS-208: upper-case BLOCKER from the server is listed as a go-live blocker', async () => {
  const { serverBlockers } = await import('../src/hrmsApi.js');
  const review = { issues: [{ severity: 'BLOCKER', step: 4, message: 'MMR has no salary account' }, { severity: 'WARNING', step: 7, message: 'x' }, { severity: 'blocker', step: 1, message: 'y' }] };
  assert.deepEqual(serverBlockers(review).map(i => i.message), ['MMR has no salary account', 'y']);
  assert.deepEqual(serverBlockers(undefined), []);
});

test('PEAKHRMS-226: the full account number is sent to the server but never kept in the wizard data', async () => {
  const { keepAccountNumber, withAccountNumbers, forgetAccountNumbers } = await import('../src/bankNumbers.js');
  const data = { companySetup: { banks: [{ id: 7, last4: '5678' }, { id: 8, last4: '1111' }] } };
  keepAccountNumber(7, '11220100045678');
  const sent = withAccountNumbers(data);
  assert.equal(sent.companySetup.banks[0].account, '11220100045678');
  assert.equal(sent.companySetup.banks[1].account, undefined);
  assert.equal(JSON.stringify(data).includes('11220100045678'), false);
  forgetAccountNumbers();
});

test('PEAKHRMS-230: the saved setup from the server replaces the screen data', async () => {
  const { fromServer } = await import('../src/serverSetup.js');
  const doc = { saved: true, companySetup: { entities: [{ code: 'MMR', name: 'Munnar Mist Resorts Pvt Ltd', signatories: [{ name: 'A', from: '2026-04-01' }] }],
    departments: [{ code: 'LND', active: false, cost: 'CC-LND-02' }], designations: [{ code: 'GRA', grade: 'G2' }], holidays: [{ name: 'Republic Day', type: 'National' }] } };
  const out = fromServer(doc, { users: [{ email: 'a@b' }], entities: [{ code: 'OLD' }] });
  assert.equal(out.entities[0].id, 'MMR');
  assert.equal(out.entities.length, 1);
  assert.equal(out.departments[0].active, false);
  assert.equal(out.designations[0].grade, 'G2');
  assert.equal(out.users[0].email, 'a@b');
});
