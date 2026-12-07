import test from 'node:test';
import assert from 'node:assert/strict';
import { createSetupExport } from '../src/tenantSetupExport.js';

test('setup exports preserve company relationships and branding without exporting other workspace state', () => {
  const group = { id: 'atlas', name: 'Atlas', code: 'ARC', accent: '#237d68', logo: 'data:image/png;base64,demo', modules: ['People'], workspace: { chats: ['private operational state'] }, setupData: { stale: true } };
  const data = { entities: [{ id: 'company-a', code: 'A', pan: 'ABCDE1234F' }], outlets: [{ id: 'outlet-a', entity: 'company-a' }], employeeImport: { imported: 1, importedRecords: [{ employee_number: 'A-00001' }], sourceRecords: [{ invalid: true }], readyRecords: [{ pending: true }] }, live: false, goLiveDate: '2026-12-02' };
  const checks = [{ label: 'Bank accounts', detail: 'Missing salary account', pass: false, step: 4 }];
  const result = createSetupExport(group, data, checks, '2026-12-02T10:00:00.000Z');
  assert.equal(result.backendConnected, false);
  assert.equal(result.mode, 'frontend-mock');
  assert.equal(result.group.accent, group.accent);
  assert.equal(result.group.logo, group.logo);
  assert.equal(result.group.workspace, undefined);
  assert.equal(result.group.setupData, undefined);
  assert.equal(result.companySetup.outlets[0].entity, result.companySetup.entities[0].id);
  assert.equal(result.companySetup.employeeImport.importedRecords.length, 1);
  assert.equal(result.companySetup.employeeImport.sourceRecords, undefined);
  assert.equal(result.companySetup.employeeImport.readyRecords, undefined);
  assert.equal(result.companySetup.previewStatus, 'draft');
  assert.equal(result.review.ready, false);
  assert.equal(result.review.blockerCount, 1);
  result.companySetup.entities[0].code = 'EDITED';
  assert.equal(data.entities[0].code, 'A');
  const other = createSetupExport({ name: 'Another', code: 'B' }, { entities: [], employeeImport: {} }, []);
  assert.equal(other.companySetup.entities.length, 0);
  assert.ok(!JSON.stringify(other).includes('ABCDE1234F'));
});

test('preview launch state and readiness reflect current review without claiming backend activation', () => {
  const data = { live: true, goLiveDate: '2026-12-02', employeeImport: { imported: 3 } };
  const checks = [{ label: 'Employees imported', detail: '3 records', pass: true, step: 9 }];
  const result = createSetupExport(undefined, data, checks);
  assert.equal(result.group.name, 'Hotel Vivek Group');
  assert.equal(result.companySetup.previewStatus, 'live');
  assert.equal(result.companySetup.goLiveDate, '2026-12-02');
  assert.equal(result.review.ready, true);
  assert.equal(result.backendConnected, false);
  assert.equal(createSetupExport(undefined, { ...data, goLiveDate: '' }, checks).review.ready, false);
});
