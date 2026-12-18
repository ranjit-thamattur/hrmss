import test from 'node:test';
import assert from 'node:assert/strict';
import { expiryDay, loadRenewalOwners, registrationKey, registrationRenewals, renewalOwnersKey, renewalToday, saveRenewalOwner } from '../src/registrationRenewals.js';

const registration = { id: 1, entity: 'a', type: 'FSSAI', status: 'Active', expires: '2027-01-14' };
const owner = { userId: 'hr', name: 'Demo HR', email: 'hr@example.test', assignedAt: '2026-12-11T10:00:00.000Z' };
function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('expiry dates accept strict ISO and legacy seed dates, reject ambiguous or rolled dates', () => {
  assert.equal(expiryDay('14 Jan 2027').iso, '2027-01-14');
  assert.equal(expiryDay('14 January 2027').iso, '2027-01-14');
  assert.equal(expiryDay('2028-02-29').iso, '2028-02-29');
  for (const value of ['', '—', '01/02/2027', '2027-02-29', '31 Apr 2027', '14 Janxyz 2027', '2027-13-01']) assert.equal(expiryDay(value), null, value);
});

test('renewal windows include overdue, today, day 30 and day 60, filter company and exemptions', () => {
  const dates = ['2026-12-10', '2026-12-11', '2027-01-10', '2027-02-09', '2027-02-10'];
  const records = dates.map((expires, id) => ({ ...registration, id, expires }));
  records.push({ ...registration, id: 8, entity: 'b', expires: '2026-12-12' }, { ...registration, id: 9, status: 'Exempt' }, { ...registration, id: 10, expires: '—' });
  const result = registrationRenewals(records, 'a', '2026-12-11');
  assert.deepEqual(result.map(item => [item.days, item.urgency]), [[-1, 'expired'], [0, 'today'], [30, 'within30'], [60, 'within60']]);
  assert.equal(registrationRenewals(records, 'b', '2026-12-11').length, 1);
  assert.equal(registrationRenewals(records, 'a', 'invalid').length, 0);
  assert.equal(records[0].days, undefined);
});

test('editing an expiry recomputes alerts and removing a registration removes its alert', () => {
  assert.equal(registrationRenewals([registration], 'a', '2026-12-11')[0].days, 34);
  assert.equal(registrationRenewals([{ ...registration, expires: '2027-09-01' }], 'a', '2026-12-11').length, 0);
  assert.equal(registrationRenewals([], 'a', '2026-12-11').length, 0);
  assert.equal(registrationRenewals([{ ...registration, status: 'Applied' }], 'a', '2026-12-11').length, 1);
});

test('today follows the tenant calendar and day differences remain stable across DST', () => {
  const now = new Date('2026-12-11T20:00:00Z');
  assert.equal(renewalToday('Asia/Kolkata', now), '2026-12-12');
  assert.equal(renewalToday('America/New_York', now), '2026-12-11');
  assert.equal(renewalToday('invalid-zone', now), '2026-12-12');
  assert.equal(registrationRenewals([{ ...registration, expires: '2027-03-15' }], 'a', '2027-03-13')[0].days, 2);
});

test('owners survive reload, tenant/company IDs isolate them, reassignment and clearing preserve others', () => {
  const storage = memory();
  saveRenewalOwner('hotel', registration, owner, storage);
  const otherCompany = { ...registration, entity: 'b' };
  saveRenewalOwner('hotel', otherCompany, { ...owner, name: 'Other HR' }, storage);
  saveRenewalOwner('meridian', registration, { ...owner, name: 'Meridian HR' }, storage);
  assert.equal(loadRenewalOwners('hotel', storage).assignments[registrationKey(registration)].name, 'Demo HR');
  assert.equal(loadRenewalOwners('meridian', storage).assignments[registrationKey(registration)].name, 'Meridian HR');
  saveRenewalOwner('hotel', registration, { ...owner, name: 'New owner' }, storage);
  assert.equal(loadRenewalOwners('hotel', storage).assignments[registrationKey(registration)].name, 'New owner');
  saveRenewalOwner('hotel', registration, null, storage);
  const saved = loadRenewalOwners('hotel', storage).assignments;
  assert.equal(saved[registrationKey(registration)], undefined);
  assert.equal(saved[registrationKey(otherCompany)].name, 'Other HR');
  assert.equal(registration.owner, undefined);
});

test('malformed or foreign stored data is reported and not overwritten by an assignment', () => {
  const storage = memory(); const key = renewalOwnersKey('hotel');
  for (const value of ['{broken', JSON.stringify({ schemaVersion: 1, tenantId: 'other', assignments: {} }), JSON.stringify({ schemaVersion: 1, tenantId: 'hotel', assignments: { bad: owner } })]) {
    storage.setItem(key, value);
    assert.ok(loadRenewalOwners('hotel', storage).error);
    assert.throws(() => saveRenewalOwner('hotel', registration, owner, storage), /could not be loaded/);
    assert.equal(storage.getItem(key), value);
  }
});

test('blocked reads and full storage fail visibly instead of claiming assignment success', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.ok(loadRenewalOwners('hotel', blocked).error);
  const full = { getItem: () => null, setItem() { throw new Error('quota'); } };
  assert.throws(() => saveRenewalOwner('hotel', registration, owner, full), /Could not save/);
  assert.throws(() => renewalOwnersKey(''), /tenant ID/);
  assert.equal(renewalOwnersKey('tenant/a'), 'peak-registration-renewals-v1:tenant%2Fa');
});
