import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEMO_PROTOCOL, demoLaunchFromHash, demoLaunchUrl, demoUrl, matchesDemoMessage, projectDemoTenant } from '../src/demoWorkspaceProtocol.js';

const tenant = { id: 'meridian', name: 'Meridian Healthcare', code: 'MRD', appName: 'Meridian People', accent: '#386d88', modules: ['People', 'Reports'], entities: [{ name: 'Meridian Company', code: 'MC' }], admin: 'Demo Admin', email: 'demo@example.test' };

test('portal and tenant protocol copies remain identical and deploy independently', { skip: !existsSync(new URL('../../../peak/admin-frontend/src/demoWorkspaceProtocol.js', import.meta.url)) }, () => {
  assert.equal(readFileSync(new URL('../src/demoWorkspaceProtocol.js', import.meta.url), 'utf8'), readFileSync(new URL('../../../peak/admin-frontend/src/demoWorkspaceProtocol.js', import.meta.url), 'utf8'));
});

test('handoff keeps only display configuration, never auth or workspace/employee data', () => {
  const projected = projectDemoTenant({ ...tenant, access_token: 'secret', password: 'secret', setupToken: 'secret', usersCount: 999, setupData: { employeeImport: { importedRecords: [{}] } }, workspaceData: { people: [{}] }, employees: 500 });
  assert.equal(projected.name, tenant.name);
  assert.equal(projected.accent, '#386d88');
  assert.equal(projected.employees, 0);
  for (const key of ['access_token', 'password', 'setupToken', 'usersCount', 'setupData', 'workspaceData']) assert.equal(projected[key], undefined);
  assert.deepEqual(projected.entities, [{ id: 'meridian-company-0', name: 'Meridian Company', code: 'MC' }]);
});

test('launch URL carries only a tenant ID and correlation ID, including custom base paths', () => {
  const url = new URL(demoLaunchUrl(tenant, 'request-12345', 'http://127.0.0.1:5173/tenant/'));
  assert.equal(url.pathname, '/tenant/'); assert.equal(url.search, '');
  assert.equal(url.href.includes('demo@example'), false);
  assert.deepEqual(demoLaunchFromHash(url.hash), { requestId: 'request-12345', tenantId: 'meridian' });
  assert.throws(() => demoLaunchFromHash('#workspace-demo=bad&tenant=meridian'), /invalid/);
  assert.equal(demoLaunchFromHash(''), null);
  for (const unsafe of ['javascript:alert(1)', 'http://user:pass@localhost:5173', 'http://localhost:5173/?token=x', 'http://localhost:5173/#x']) assert.throws(() => demoUrl(unsafe));
});

test('origin, exact source window, request and tenant must all match', () => {
  const source = {};
  const expected = { source, origin: 'http://127.0.0.1:5174', type: 'configuration', requestId: 'request-12345', tenantId: 'meridian' };
  const event = { source, origin: expected.origin, data: { protocol: DEMO_PROTOCOL, ...expected, client: tenant } };
  assert.equal(matchesDemoMessage(event, expected), true);
  for (const patch of [{ source: {} }, { source: null }, { origin: 'http://localhost:5174' }, { origin: 'http://evil.example' }, { data: { ...event.data, requestId: 'stale-12345' } }, { data: { ...event.data, tenantId: 'hotel-vivek' } }, { data: { ...event.data, type: 'opened' } }, { data: null }]) assert.equal(matchesDemoMessage({ ...event, ...patch }, expected), false);
});

test('invalid tenant identities and foreign modules cannot flow into the workspace', () => {
  assert.throws(() => projectDemoTenant({ ...tenant, id: '../other' }), /Invalid tenant/);
  assert.throws(() => projectDemoTenant({ ...tenant, entities: [{ name: 'One', code: 'A' }, { name: 'Two', code: 'A' }] }), /Duplicate/);
  const safe = projectDemoTenant({ ...tenant, modules: ['People', 'Unknown', 'People'], logo: 'javascript:alert(1)', accent: 'bad' });
  assert.deepEqual(safe.modules, ['People']); assert.equal(safe.logo, ''); assert.equal(safe.accent, '#47745d');
});
