import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroupOnboardingExport } from '../src/groupOnboardingExport.js';

test('group launch export captures all six steps and excludes company setup and operational records', () => {
  const group = {
    id: 'group-test', name: 'Meridian Collective', code: 'MCG', industry: 'Retail', domain: 'meridian-demo', city: 'Pune', country: 'India',
    appName: 'Meridian People', logo: 'data:image/png;base64,demo', accent: '#24785f', navigation: 'Light', density: 'Compact', welcome: 'Welcome, Meridian.',
    entities: [{ id: 'entity-test', name: 'Meridian Services', code: 'MSL', pan: 'not-a-group-wizard-field' }],
    modules: ['People', 'Payroll'], currency: 'INR', timezone: 'Asia/Kolkata', fiscal: 'April', language: 'Hindi',
    admin: 'Demo Admin', email: 'admin@example.com', role: 'Group owner', launchDate: '2026-12-02', confirmed: true, status: 'Live',
    setupData: { banks: ['company setup data'] }, workspace: { chats: ['operational data'] },
  };
  const result = createGroupOnboardingExport(group, '2026-12-02T12:00:00.000Z');
  assert.equal(result.format, 'peak-hrms.group-onboarding-preview');
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.mode, 'frontend-mock');
  assert.equal(result.backendConnected, false);
  assert.equal(result.groupId, group.id);
  assert.equal(result.exportedAt, '2026-12-02T12:00:00.000Z');
  assert.equal(Object.keys(result.steps).length, 6);
  assert.equal(result.steps.groupProfile.domain, 'meridian-demo');
  assert.equal(result.steps.brandExperience.logo, group.logo);
  assert.equal(result.steps.brandExperience.density, 'Compact');
  assert.deepEqual(result.steps.companyStructure.entities, [{ id: 'entity-test', name: 'Meridian Services', code: 'MSL' }]);
  assert.deepEqual(result.steps.modulesDefaults.modules, ['People', 'Payroll']);
  assert.equal(result.steps.modulesDefaults.language, 'Hindi');
  assert.deepEqual(result.steps.primaryAdmin, { name: 'Demo Admin', email: 'admin@example.com', role: 'Group owner' });
  assert.deepEqual(result.steps.reviewLaunch, { launchDate: '2026-12-02', confirmed: true, previewStatus: 'Live' });
  assert.ok(!JSON.stringify(result).includes('company setup data'));
  assert.ok(!JSON.stringify(result).includes('operational data'));
  result.steps.companyStructure.entities[0].code = 'CHANGED';
  result.steps.modulesDefaults.modules.push('Attendance');
  assert.equal(group.entities[0].code, 'MSL');
  assert.deepEqual(group.modules, ['People', 'Payroll']);
});

test('a group with deferred companies exports an empty structure without sample records', () => {
  const result = createGroupOnboardingExport({ id: 'new', name: 'New Group', code: 'NEW', entities: [], logo: '', confirmed: true, status: 'Live' });
  assert.deepEqual(result.steps.companyStructure.entities, []);
  assert.equal(result.steps.brandExperience.logo, '');
  assert.equal(result.steps.groupProfile.name, 'New Group');
  assert.ok(!JSON.stringify(result).includes('Hotel Vivek'));
});
