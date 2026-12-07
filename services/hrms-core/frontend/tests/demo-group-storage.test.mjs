import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_GROUPS_KEY, loadDemoGroups, saveDemoGroups } from '../src/demoGroupStorage.js';

const fallback = [{ id: 'hotel', name: 'Hotel Vivek', status: 'Live' }];
const demo = { id: 'group-a', name: 'Meridian Demo', code: 'MDG', domain: 'meridian-demo', appName: 'Meridian People', logo: 'data:image/png;base64,demo', accent: '#24785f', navigation: 'Light', density: 'Compact', modules: ['People', 'Payroll'], admin: 'Demo Admin', email: 'admin@example.com', role: 'Group owner', launchDate: '2026-12-03', confirmed: true, status: 'Live', entities: [{ name: 'Meridian Services', code: 'MSL' }], setupData: { banks: ['not persisted'] }, workspace: { people: ['not persisted'] } };
function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('a fresh load restores group branding and companies from saved six-step JSON without workspace records', () => {
  const storage = memoryStorage();
  assert.equal(saveDemoGroups([...fallback, demo], storage), '');
  const stored = JSON.parse(storage.getItem(DEMO_GROUPS_KEY));
  assert.equal(stored.groups.length, 1);
  assert.equal(stored.groups[0].format, 'peak-hrms.group-onboarding-preview');
  assert.ok(!storage.getItem(DEMO_GROUPS_KEY).includes('not persisted'));
  const loaded = loadDemoGroups(fallback, storage);
  assert.equal(loaded.error, '');
  const group = loaded.clients.find(item => item.id === demo.id);
  assert.equal(group.logo, demo.logo);
  assert.equal(group.accent, demo.accent);
  assert.equal(group.appName, demo.appName);
  assert.equal(group.status, 'Live');
  assert.equal(group.domain, demo.domain);
  assert.equal(group.role, 'Group owner');
  assert.deepEqual(group.modules, demo.modules);
  assert.deepEqual(group.entities, demo.entities);
  assert.equal(group.setupData, undefined);
  assert.equal(group.workspace, undefined);
  assert.equal(loaded.clients.filter(item => item.id === 'hotel').length, 1);
});

test('drafts, including an empty saved draft, survive reload and later launch replaces their record', () => {
  const storage = memoryStorage();
  const draft = { ...demo, id: 'draft-a', name: '', code: '', status: 'Draft', confirmed: false, entities: [] };
  saveDemoGroups([draft, demo], storage);
  const loaded = loadDemoGroups(fallback, storage);
  assert.equal(loaded.error, '');
  assert.equal(loaded.clients.find(item => item.id === draft.id).status, 'Draft');
  const launched = { ...draft, name: 'Second Group', code: 'SG', status: 'Live', confirmed: true };
  saveDemoGroups([launched, ...loaded.clients.filter(item => item.id !== draft.id)], storage);
  const refreshed = loadDemoGroups(fallback, storage);
  assert.equal(refreshed.clients.filter(item => item.id === draft.id).length, 1);
  assert.equal(refreshed.clients.find(item => item.id === draft.id).status, 'Live');
  assert.equal(refreshed.clients.find(item => item.id === demo.id).name, demo.name);
});

test('corrupt or unavailable storage falls back visibly and failed writes preserve the prior saved value', () => {
  const storage = memoryStorage();
  storage.setItem(DEMO_GROUPS_KEY, '{broken');
  assert.deepEqual(loadDemoGroups(fallback, storage).clients, fallback);
  assert.ok(loadDemoGroups(fallback, storage).error);
  assert.equal(storage.getItem(DEMO_GROUPS_KEY), '{broken');
  storage.setItem(DEMO_GROUPS_KEY, JSON.stringify({ format: 'peak-hrms.demo-groups', schemaVersion: 1, groups: [{ groupId: 'bad' }] }));
  assert.ok(loadDemoGroups(fallback, storage).error);
  saveDemoGroups([demo], storage);
  const before = storage.getItem(DEMO_GROUPS_KEY);
  const blocked = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.ok(loadDemoGroups(fallback, blocked).error);
  assert.match(saveDemoGroups([demo], blocked), /Could not save/);
  assert.equal(storage.getItem(DEMO_GROUPS_KEY), before);
});
