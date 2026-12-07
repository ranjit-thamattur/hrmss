import test from 'node:test';
import assert from 'node:assert/strict';
import { canInvite, configurationSnapshot, invitationIdFromHash, invitationUrl, loadPortal, PORTAL_STORAGE_KEY, prepareInvitation, sampleTenants, saveConfiguration, savePortal } from '../src/portalModel.js';
import { demoMetrics, fetchMetrics, metricsEndpoint, validateMetrics } from '../src/metrics.js';

const recipient = { name: 'Test Administrator', email: 'admin@example.com' };
const ready = sampleTenants[0];
const draft = sampleTenants[2];
const stamp = '2026-12-07T06:00:00Z';
const makeInvite = (tenant = ready, id = 'invite-test-0001') => prepareInvitation(tenant, recipient, id, stamp);
function storage() { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }; }

test('first-admin invitations are gated by deployment readiness, independently of configuration', () => {
  assert.equal(canInvite(ready), true);
  for (const status of ['Not provisioned', 'Provisioning', 'Failed']) {
    assert.equal(canInvite({ ...ready, deploymentStatus: status }), false);
    assert.throws(() => makeInvite({ ...ready, deploymentStatus: status }), /deployment must be ready/);
  }
  assert.throws(() => makeInvite({ ...draft, configurationReady: true }), /deployment must be ready/);
});

test('saving group configuration never provisions a deployment, sends an invite or creates login users', () => {
  const result = saveConfiguration(sampleTenants, { ...draft, name: 'Atlas Updated' }, true, stamp);
  assert.equal(result[0].configurationReady, true);
  assert.equal(result[0].deploymentStatus, 'Not provisioned');
  assert.equal(result[0].usersCount, 0);
  assert.equal(result[0].invitationStatus, 'Not invited');
  assert.equal(result.length, sampleTenants.length);
  assert.equal(result[1].name, ready.name);
});

test('configuration edits cannot overwrite another tenant identity or change deployment/user counts', () => {
  assert.throws(() => saveConfiguration(sampleTenants, { ...draft, code: ready.code }, true), /already belongs/);
  const result = saveConfiguration(sampleTenants, { ...ready, usersCount: 900, deploymentStatus: 'Failed' }, true);
  assert.equal(result[0].usersCount, ready.usersCount);
  assert.equal(result[0].deploymentStatus, 'Ready');
});

test('invitation previews validate the recipient and contain neither passwords nor delivery claims', () => {
  const value = makeInvite();
  assert.equal(value.tenantId, ready.id);
  assert.equal(value.email, recipient.email);
  assert.equal(value.delivery, 'not-sent');
  assert.equal(value.status, 'Preview prepared');
  assert.equal(value.password, undefined);
  assert.throws(() => prepareInvitation(ready, { name: 'A', email: 'bad' }), /full name/);
  assert.throws(() => prepareInvitation(ready, { name: 'Admin', email: 'bad' }), /valid work email/);
});

test('preview links remove query data and contain only an opaque local record identifier', () => {
  const link = invitationUrl('invite-test-0001', 'http://127.0.0.1:5174/portal/?token=secret#old');
  assert.equal(link, 'http://127.0.0.1:5174/portal/#invite-preview=invite-test-0001');
  assert.equal(invitationIdFromHash(new URL(link).hash), 'invite-test-0001');
  assert.equal(invitationIdFromHash('#other'), null);
  assert.equal(invitationIdFromHash('#invite-preview=../../bad'), '');
  assert.throws(() => invitationUrl(undefined, 'https://example.com'));
});

test('portal persistence is separate from legacy tenant storage and excludes authentication/company records', () => {
  const store = storage();
  store.setItem('peak-demo-groups-v1', 'legacy-group-data');
  const tenants = [{ ...ready, password: 'never-export', token: 'never-export', setupData: { private: 'never-export' } }, ...sampleTenants.slice(1)];
  const invitation = { ...makeInvite(), temporaryPassword: 'never-export' };
  savePortal(tenants, [invitation], store);
  assert.equal(store.getItem(PORTAL_STORAGE_KEY).includes('never-export'), false);
  assert.equal(store.getItem('peak-demo-groups-v1'), 'legacy-group-data');
  const loaded = loadPortal(store);
  assert.equal(loaded.error, '');
  assert.equal(loaded.tenants.length, sampleTenants.length);
  assert.equal(loaded.invitations[0].tenantId, ready.id);
});

test('invalid storage, foreign invitations and quota failures cannot silently produce successful saves', () => {
  const store = storage();
  store.setItem(PORTAL_STORAGE_KEY, '{broken');
  assert.match(loadPortal(store).error, /could not be loaded/);
  assert.equal(store.getItem(PORTAL_STORAGE_KEY), '{broken');
  assert.throws(() => savePortal(sampleTenants, [{ ...makeInvite(), tenantId: 'missing' }], store));
  assert.throws(() => savePortal(sampleTenants, [makeInvite(), makeInvite()], store));
  assert.throws(() => savePortal(sampleTenants, [], { setItem: () => { throw new Error('quota'); } }), /quota/);
});

test('six-step snapshot remains a frontend configuration, without deployment readiness or invite credentials', () => {
  const snapshot = configurationSnapshot({ ...ready, setupToken: 'never-export' });
  assert.equal(snapshot.format, 'peak-hrms.group-onboarding-preview');
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.backendConnected, false);
  assert.equal(snapshot.steps.primaryAdmin.email, ready.email);
  assert.equal(snapshot.steps.reviewLaunch.previewStatus, 'Draft');
  assert.equal(JSON.stringify(snapshot).includes('never-export'), false);
  assert.equal(snapshot.deploymentStatus, undefined);
});

test('cross-tenant KPI counts login users, never employee totals or newly prepared invitation previews', () => {
  const tenants = sampleTenants.map(item => ({ ...item, employees: 5000 }));
  const metrics = demoMetrics(tenants, [makeInvite()]);
  assert.equal(metrics.counts.totalUsers, 20);
  assert.equal(metrics.counts.totalTenants, 4);
  assert.equal(metrics.counts.readyTenants, 2);
  assert.equal(metrics.counts.pendingInvitations, 2);
  assert.equal(metrics.previewInvitations, 1);
  assert.equal(metrics.source, 'demo');
});

test('live metrics response validation rejects partial, negative and duplicate data instead of using sample counts', () => {
  const good = { ...demoMetrics(sampleTenants), asOf: stamp };
  assert.equal(validateMetrics(good).source, 'live');
  assert.throws(() => validateMetrics({}), /does not match/);
  assert.throws(() => validateMetrics({ ...good, counts: { ...good.counts, totalUsers: -1 } }));
  assert.throws(() => validateMetrics({ ...good, perTenant: [good.perTenant[0], good.perTenant[0]] }));
});

test('live metrics endpoint is explicitly configured and rejects credentials or nonlocal HTTP', () => {
  assert.throws(() => metricsEndpoint(''), /waiting/);
  assert.throws(() => metricsEndpoint('http://api.example.com/metrics'), /HTTPS/);
  assert.throws(() => metricsEndpoint('https://user:secret@example.com/metrics'), /embedded credentials/);
  assert.equal(metricsEndpoint('/platform-metrics', 'https://portal.example.com'), 'https://portal.example.com/platform-metrics');
  assert.equal(metricsEndpoint('http://localhost:9000/metrics'), 'http://localhost:9000/metrics');
});

test('metrics adapter makes a read-only request, forwards cancellation and preserves permission errors', async () => {
  const controller = new AbortController();
  let called;
  const good = demoMetrics(sampleTenants);
  const result = await fetchMetrics('http://localhost:9000/metrics', { signal: controller.signal, fetchImpl: async (url, options) => { called = { url, options }; return { ok: true, json: async () => good }; } });
  assert.equal(called.options.method, 'GET');
  assert.equal(called.options.signal, controller.signal);
  assert.equal(called.options.credentials, 'same-origin');
  assert.equal(result.source, 'live');
  await assert.rejects(fetchMetrics('http://localhost:9000/metrics', { fetchImpl: async () => ({ ok: false, status: 403 }) }), /cannot access/);
  await assert.rejects(fetchMetrics('http://localhost:9000/metrics', { fetchImpl: async () => ({ ok: false, status: 401 }) }), /Sign-in is required/);
});
