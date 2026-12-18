import test from 'node:test';
import assert from 'node:assert/strict';
import { fromServer } from '../src/serverSetup.js';
import { createTenantSetup } from '../src/tenantSetupDefaults.js';
import { emptyWorkspace, tenantEmployees } from '../src/tenantWorkspaceModel.js';
import { hierarchyIssues } from '../src/tenantHierarchy.js';
import { assignableDepartments } from '../src/departmentAccess.js';
import {
  approvePolicy, applicable, emptyState, importAttendance, policyDraft, readState, savePolicy,
  saveState, submitApplication, decideApplication, validateAttendanceRows,
} from '../src/features/attendance-leave/model.js';

const date = '2026-12-14';
const hr = { role: 'hr', name: 'Test HR' };
const client = { id: 'resume-test', code: 'TEST', name: 'Resume test', entities: [] };
function fixture() {
  const current = {
    ...createTenantSetup(client),
    entities: [{ id: 'local-company', code: 'TEST', name: 'Old name' }],
    outlets: [{ id: 'local-outlet', code: 'HOTEL', entity: 'local-company', name: 'Hotel' }],
    users: [{ id: 'admin', role: 'Master admin', scope: 'local-company' }],
    employeeImport: { imported: 1, importedRecords: [{ employee_number: 'TEST001', first_name: 'Asha', last_name: 'Demo',
      date_of_birth: '1994-03-21', gender: 'female', phone: '9000000001', date_of_joining: '2020-01-01',
      legal_entity_code: 'TEST', location_code: 'HOTEL', department_code: 'FO', designation_code: 'REC' }] },
  };
  const doc = { saved: true, companySetup: {
    entities: [{ id: 'TEST', code: 'TEST', name: 'Server name', signatories: [] }],
    outlets: [{ id: 'HOTEL', code: 'HOTEL', entity: 'TEST', name: 'Server hotel', parentOutletId: '' }],
    departments: [{ code: 'FO', name: 'Front Office', entities: ['TEST'], active: true, cost: 'CC-NEW' }],
    numbering: { mode: 'entity', series: [{ entity: 'TEST', prefix: 'TEST-', digits: 5, next: 2 }] },
    banks: [{ id: 5, entity: 'TEST', last4: '6789', accountOnFile: true }],
    registrations: [{ id: 6, entity: 'TEST', type: 'GST' }],
    holidays: [{ date: '2026-12-25', name: 'Holiday', type: 'National' }],
  } };
  return { current, doc };
}

test('server reload preserves local policy coverage and resumes attendance, employee leave and approval after storage reload', () => {
  const { current, doc } = fixture();
  const people = tenantEmployees(client, current, emptyWorkspace());
  const draft = { ...policyDraft(date), code: 'OPS', name: 'Operations', companies: ['local-company'], outlets: ['local-outlet'], approvalRoles: ['hr'] };
  const saved = savePolicy(emptyState(client.id), draft, hr);
  const policyResult = approvePolicy(saved.state, saved.policy.id, { role: 'master', name: 'Master admin' });
  const rows = validateAttendanceRows([{ employeeCode: 'TEST001', date, status: 'Present' }], people, date);
  assert.deepEqual(rows[0].issues, []);
  const imported = importAttendance(policyResult.state, rows, 'skip', hr, 'test.xlsx', date);
  const employee = { role: 'employee', employeeId: people[0].id, name: people[0].name };
  const requested = submitApplication(imported.state, { from: '2026-12-15', to: '2026-12-15', typeCode: 'CL', portion: 'full', reason: 'Personal leave' }, people[0], policyResult.policy, employee, date, []);
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  saveState({ ...requested.state, directory: people }, 0, storage);
  const before = JSON.stringify(requested.state);
  const loaded = fromServer(doc, current);
  const resumedPeople = tenantEmployees(client, loaded, emptyWorkspace());
  const resumed = readState(client.id, storage).state;
  assert.equal(loaded.entities[0].name, 'Server name');
  assert.equal(loaded.departments[0].cost, 'CC-NEW');
  assert.equal(resumedPeople[0].id, people[0].id);
  assert.equal(resumedPeople[0].entity, 'local-company');
  assert.equal(resumedPeople[0].outlet, 'local-outlet');
  assert.equal(applicable(resumed.policies[0], resumedPeople[0]), true);
  assert.equal(resumed.attendance[0].employee, resumedPeople[0].id);
  assert.equal(resumed.requests[0].status, 'Pending');
  const approved = decideApplication(resumed, resumed.requests[0].id, 'Approved', 'Reviewed after reload', hr, resumedPeople);
  assert.equal(approved.request.status, 'Approved');
  assert.equal(JSON.stringify(requested.state), before);
  assert.equal(readState('other-tenant', storage).state.requests.length, 0);
  assert.deepEqual(loaded.users, current.users);
  assert.deepEqual(loaded.employeeImport, current.employeeImport);
});

test('server hierarchy references and company-scoped outlets keep their matching frontend IDs', () => {
  const { current, doc } = fixture();
  current.entities.push({ id: 'local-child', code: 'CHILD', parentEntityId: 'local-company' });
  current.outlets.push({ id: 'child-outlet', code: 'CAFE', entity: 'local-company' }, { id: 'other-hotel', code: 'HOTEL', entity: 'local-child' });
  doc.companySetup.entities.push({ code: 'CHILD', parentEntityId: 'TEST' });
  doc.companySetup.outlets.push({ code: 'CAFE', entity: 'TEST', parentOutletId: 'HOTEL' }, { code: 'HOTEL', entity: 'CHILD' });
  const loaded = fromServer(doc, current);
  assert.equal(loaded.entities[1].parentEntityId, 'local-company');
  assert.equal(loaded.outlets[1].parentOutletId, 'local-outlet');
  assert.equal(loaded.outlets[2].id, 'other-hotel');
  assert.equal(loaded.outlets[2].entity, 'local-child');
  assert.equal(loaded.numbering.series[0].entity, 'local-company');
  assert.equal(loaded.banks[0].entity, 'local-company');
  assert.equal(loaded.registrations[0].entity, 'local-company');
  assert.deepEqual(hierarchyIssues(loaded), []);
  const fresh = fromServer(doc, createTenantSetup(client));
  assert.equal(fresh.entities[0].id, 'TEST');
  assert.equal(fresh.outlets[0].entity, 'TEST');
});

test('a department turned off on the server is unavailable for new assignments without rewriting historical employees', () => {
  const { current, doc } = fixture();
  assert.equal(assignableDepartments(fromServer(doc, current), 'TEST').length, 1);
  doc.companySetup.departments[0].active = false;
  const loaded = fromServer(doc, current);
  assert.equal(assignableDepartments(loaded, 'TEST').length, 0);
  assert.equal(tenantEmployees(client, loaded, emptyWorkspace())[0].department, 'FO');
  assert.equal(loaded.employeeImport.importedRecords[0].date_of_birth, '1994-03-21');
});
