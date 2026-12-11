import test from 'node:test';
import assert from 'node:assert/strict';
import { blankHotelWorkspace, HOTEL_BACKUP_KEY, HOTEL_RESET_KEYS, HOTEL_WORKSPACE_KEY, loadHotelWorkspace, resetHotelWorkspace, restoreHotelWorkspace, saveHotelWorkspace } from '../src/hotelWorkspaceStorage.js';
import { createTenantSetup } from '../src/tenantSetupDefaults.js';
import { tenantEmployees, emptyWorkspace } from '../src/tenantWorkspaceModel.js';

function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

test('Hotel Vivek keeps its identity but has no seeded setup, people or workflow records', () => {
  const client = blankHotelWorkspace();
  assert.equal(client.name, 'Hotel Vivek Group'); assert.equal(client.id, 'hotel-vivek');
  assert.equal(client.admin, ''); assert.equal(client.employees, 0); assert.deepEqual(client.entities, []);
  for (const key of ['entities', 'outlets', 'registrations', 'banks', 'departments', 'designations', 'grades', 'employmentTypes', 'holidays', 'shifts', 'weeklyOffs', 'users']) assert.deepEqual(client.setupData[key], [], key);
  assert.equal(client.setupData.live, false); assert.equal(client.setupData.employeeImport.imported, 0);
  assert.deepEqual(client.setupData.numbering.series, []);
  for (const rows of Object.values(client.workspaceData)) assert.deepEqual(rows, []);
  assert.deepEqual(tenantEmployees(client, client.setupData, emptyWorkspace()), []);
});

test('first blank load archives only Hotel Vivek keys and does not repeat the reset after saving', () => {
  const storage = memory();
  for (const key of HOTEL_RESET_KEYS) if (key !== HOTEL_WORKSPACE_KEY) storage.setItem(key, 'legacy ' + key);
  storage.setItem('peak-attendance-leave-v1:meridian', 'keep meridian'); storage.setItem('peak-demo-groups-v1', 'keep admin tenants');
  const first = loadHotelWorkspace(storage); assert.equal(first.error, '');
  const backup = storage.getItem(HOTEL_BACKUP_KEY);
  for (const key of HOTEL_RESET_KEYS) if (key !== HOTEL_WORKSPACE_KEY) { assert.equal(storage.getItem(key), null); assert.equal(JSON.parse(backup).values[key], 'legacy ' + key); }
  first.client.setupData.entities.push({ id: 'new', code: 'NEW', name: 'New company' });
  first.client.entities = first.client.setupData.entities;
  saveHotelWorkspace(first.client, storage);
  assert.equal(loadHotelWorkspace(storage).client.setupData.entities[0].code, 'NEW');
  assert.equal(storage.getItem(HOTEL_BACKUP_KEY), backup);
  assert.equal(storage.getItem('peak-attendance-leave-v1:meridian'), 'keep meridian');
  assert.equal(storage.getItem('peak-demo-groups-v1'), 'keep admin tenants');
});

test('explicit reset and undo recover saved setup, time records and owners without touching another tenant', () => {
  const storage = memory(); const client = blankHotelWorkspace();
  client.setupData.users.push({ id: 'admin', name: 'My admin', role: 'Master admin', status: 'Active' });
  saveHotelWorkspace(client, storage);
  storage.setItem('peak-attendance-leave-v1:hotel-vivek', 'saved time records');
  storage.setItem('peak-registration-renewals-v1:hotel-vivek', 'saved owners');
  storage.setItem('peak-registration-renewals-v1:meridian', 'other owners');
  assert.equal(resetHotelWorkspace(storage).setupData.users.length, 0);
  assert.equal(restoreHotelWorkspace(storage).setupData.users[0].name, 'My admin');
  assert.equal(storage.getItem('peak-attendance-leave-v1:hotel-vivek'), 'saved time records');
  assert.equal(storage.getItem('peak-registration-renewals-v1:hotel-vivek'), 'saved owners');
  assert.equal(storage.getItem('peak-registration-renewals-v1:meridian'), 'other owners');
});

test('a failed archive prevents deletion; failure after archive rolls original keys back', () => {
  const base = memory(); base.setItem('peak-tenant-onboarding-v3', 'keep setup');
  const blocked = { ...base, setItem() { throw new Error('quota'); } };
  assert.throws(() => resetHotelWorkspace(blocked));
  assert.equal(base.getItem('peak-tenant-onboarding-v3'), 'keep setup');
  let fail = true;
  const interrupted = { ...base, setItem(key, value) { if (key === HOTEL_WORKSPACE_KEY && fail) { fail = false; throw new Error('quota'); } base.setItem(key, value); } };
  assert.throws(() => resetHotelWorkspace(interrupted), /could not be reset/);
  assert.equal(base.getItem('peak-tenant-onboarding-v3'), 'keep setup');
  assert.ok(base.getItem(HOTEL_BACKUP_KEY));
});

test('invalid active data is reported rather than silently reset; foreign clients cannot be saved', () => {
  const storage = memory(); storage.setItem(HOTEL_WORKSPACE_KEY, '{invalid');
  assert.ok(loadHotelWorkspace(storage).error);
  assert.equal(storage.getItem(HOTEL_WORKSPACE_KEY), '{invalid');
  assert.throws(() => saveHotelWorkspace({ ...blankHotelWorkspace(), id: 'meridian' }, storage));
});

test('other tenant setup still receives its explicitly configured companies and primary admin', () => {
  const setup = createTenantSetup({ id: 'other', name: 'Other tenant', code: 'OTH', entities: [{ name: 'Other company', code: 'OC' }], admin: 'Provided admin', email: 'admin@example.test' });
  assert.equal(setup.entities[0].code, 'OC'); assert.equal(setup.users[0].name, 'Provided admin');
  assert.equal(setup.users[0].role, 'Master admin');
});

test('undo the initial migration restores the saved legacy setup and directory snapshots', () => {
  const storage = memory(); const setup = blankHotelWorkspace().setupData;
  setup.entities = [{ id: 'a', code: 'A', name: 'Saved company' }];
  setup.users = [{ name: 'Saved admin', email: 'saved@example.test', role: 'Master admin', status: 'Active' }];
  storage.setItem('peak-tenant-onboarding-v3', JSON.stringify(setup));
  storage.setItem('peak-attendance-leave-v1:hotel-vivek', JSON.stringify({ directory: [{ id: 'saved', name: 'Saved person', code: 'A01' }] }));
  loadHotelWorkspace(storage);
  const restored = restoreHotelWorkspace(storage);
  assert.equal(restored.setupData.entities[0].name, 'Saved company');
  assert.equal(restored.admin, 'Saved admin'); assert.equal(restored.workspaceData.people[0].name, 'Saved person');
  assert.equal(restored.employees, 1);
});
