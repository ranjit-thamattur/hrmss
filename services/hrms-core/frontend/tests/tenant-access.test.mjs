import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessScreen, canManagePeople, defaultScreen, requestedScreen, rolePages, screenUrl } from '../src/tenantAccess.js';
import { approvePolicy, canSeePerson, decideApplication, emptyState, policyDraft, savePolicy, submitApplication } from '../src/features/attendance-leave/model.js';

const modules = ['People', 'Attendance', 'Payroll', 'Performance', 'Reports', 'Communications'];

test('company setup belongs only to Master admin; unknown roles and screens fail closed', () => {
  assert.equal(canAccessScreen('master', 'W4', modules), true);
  for (const role of ['hr', 'head', 'gm', 'employee', '', 'admin', '__proto__', 'unknown']) assert.equal(canAccessScreen(role, 'W4', modules), false);
  for (const screen of ['W0', 'W28', 'W4/settings', 'company-setup']) assert.equal(canAccessScreen('master', screen, modules), false);
  assert.equal(canAccessScreen('unknown', 'W2', modules), false);
});

test('HR retains people and attendance/leave operations without setup or finance approval; other roles have separate menus', () => {
  for (const screen of ['W5', 'W6', 'W10', 'W11', 'W12', 'W13', 'W26']) assert.equal(canAccessScreen('hr', screen, modules), true);
  for (const screen of ['W4', 'W15', 'W23']) assert.equal(canAccessScreen('hr', screen, modules), false);
  for (const screen of ['W4', 'W12', 'W13', 'W19', 'W22']) assert.equal(canAccessScreen('head', screen, modules), false);
  assert.equal(canAccessScreen('head', 'W26', modules), true);
  assert.equal(canAccessScreen('gm', 'W23', modules), true);
  assert.equal(canAccessScreen('gm', 'W13', modules), false);
  for (const screen of rolePages.employee) assert.equal(canAccessScreen('employee', screen, modules), true);
  for (const screen of ['W4', 'W6', 'W10', 'W13', 'W26', 'chat']) assert.equal(canAccessScreen('employee', screen, modules), false);
});

test('disabled modules cannot be opened by a direct address, even by Master admin', () => {
  assert.equal(canAccessScreen('master', 'W13', ['People']), false);
  assert.equal(canAccessScreen('hr', 'W10', ['People']), false);
  assert.equal(canAccessScreen('master', 'W4', []), true);
  assert.equal(defaultScreen('employee', ['Attendance']), 'W11');
  assert.equal(defaultScreen('gm', ['People']), 'W2');
});

test('screen links preserve tenant handoff fragments and never grant a role', () => {
  const original = 'https://tenant.example/?other=keep#workspace-demo=opaque-request&tenant=meridian';
  const link = screenUrl(original, 'W4');
  assert.equal(new URL(link).hash, new URL(original).hash);
  assert.equal(new URL(link).searchParams.get('other'), 'keep');
  assert.equal(requestedScreen(link), 'W4');
  assert.equal(canAccessScreen('employee', requestedScreen(link), modules), false);
  assert.equal(canAccessScreen('hr', requestedScreen(link + '&role=master'), modules), false);
  assert.equal(requestedScreen('https://tenant.example/#screen=W13'), 'W13');
});

test('Master admin can maintain attendance/leave without bypassing the policy approval stage', () => {
  const master = { role: 'master', name: 'Master preview' }, hr = { role: 'hr', name: 'HR preview' };
  const person = { id: 'person-1', code: 'DEMO1', name: 'Demo Person', joined: '2020-01-01', status: 'Active' };
  assert.equal(canManagePeople('master'), true);
  assert.equal(canManagePeople('head'), false);
  assert.equal(canSeePerson(master, person), true);
  const draft = { ...policyDraft('2026-12-11'), name: 'Preview policy', code: 'TEST' };
  const saved = savePolicy(emptyState('tenant-a'), draft, hr);
  const { state, policy } = approvePolicy(saved.state, saved.policy.id, master);
  const application = { employee: person.id, from: '2026-12-11', to: '2026-12-11', portion: 'full', typeCode: 'CL', reason: 'Test application' };
  const submitted = submitApplication(state, application, person, policy, hr, '2026-12-11');
  assert.throws(() => decideApplication(submitted.state, submitted.request.id, 'Approved', 'Reviewed', master, [person]), /different approval role/);
  assert.equal(decideApplication(submitted.state, submitted.request.id, 'Approved', 'Reviewed', hr, [person]).request.status, 'Approved');
});
