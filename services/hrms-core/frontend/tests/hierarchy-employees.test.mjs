import test from 'node:test';
import assert from 'node:assert/strict';
import { descendants, hierarchyIssues, hierarchyName, hierarchyPath, normalizeHierarchy, parentOptions } from '../src/tenantHierarchy.js';
import { addEmployeeRecords } from '../src/employeeOnboarding.js';
import { serializeCsvRecords, validateEmployeeCsv } from '../src/tenantImport.js';
import { emptyWorkspace, tenantEmployees } from '../src/tenantWorkspaceModel.js';
import { createSetupExport } from '../src/tenantSetupExport.js';

const setup = () => ({
  groupCode: 'TEST', entities: [{ id: 'a', code: 'A', name: 'Company A' }, { id: 'b', code: 'B', name: 'Company B', parentEntityId: 'a' }],
  outlets: [{ id: 'hotel', code: 'HOT', entity: 'b', name: 'Hotel' }, { id: 'cafe', code: 'CAF', entity: 'b', name: 'Café', inside: 'Hotel' }],
  departments: [{ code: 'OPS' }], designations: [{ code: 'CREW' }], employeeImport: { imported: 0, importedRecords: [] },
  numbering: { mode: 'entity', keepImported: true, series: [{ entity: 'b', prefix: 'B-', digits: 4, next: 1 }] },
});
const person = () => ({ first_name: 'Alex', last_name: 'Sample', date_of_birth: '1994-03-21', gender: 'other', phone: '9000000001', legal_entity_code: 'B', location_code: 'CAF', department_code: 'OPS', designation_code: 'CREW', date_of_joining: '2026-12-07', email: 'alex@example.test', monthly_gross: '10000' });

test('hierarchy labels use the current immediate parent and keep root names plain', () => {
  const data = normalizeHierarchy(setup());
  const [root, child] = data.entities;
  const [hotel, cafe] = data.outlets;
  assert.equal(hierarchyName(data, root, 'company'), 'Company A');
  assert.equal(hierarchyName(data, child, 'company'), 'Company B (sub-entity of Company A)');
  assert.equal(hierarchyName(data, hotel, 'outlet'), 'Hotel (outlet of Company B)');
  assert.equal(hierarchyName(data, cafe, 'outlet'), 'Café (sub-outlet of Hotel)');
  hotel.name = 'New Hotel';
  assert.equal(hierarchyName(data, cafe, 'outlet'), 'Café (sub-outlet of New Hotel)');
});

test('50 nested companies keep their full path and descendants after JSON reload', () => {
  const entities = Array.from({ length: 50 }, (_, index) => ({ id: String(index), name: `Company ${index}`, parentEntityId: index ? String(index - 1) : '' }));
  const data = normalizeHierarchy(JSON.parse(JSON.stringify({ entities, outlets: [] })));
  assert.equal(hierarchyIssues(data).length, 0);
  assert.equal(descendants(data.entities, '0', 'parentEntityId').size, 50);
  assert.equal(hierarchyPath(data.entities, '49', 'parentEntityId').split(' / ').length, 50);
  assert.deepEqual(parentOptions(data.entities, '0', 'parentEntityId', 'Group'), [{ value: '', label: 'Group' }]);
});

test('legacy nesting migrates only an unambiguous same-company name and survives renaming', () => {
  let data = normalizeHierarchy(setup());
  assert.equal(data.outlets[1].parentOutletId, 'hotel');
  data.outlets[0].name = 'Renamed Hotel'; data = normalizeHierarchy(data);
  assert.equal(data.outlets[1].inside, 'Renamed Hotel');
  const ambiguous = normalizeHierarchy({ ...setup(), outlets: [...setup().outlets, { id: 'other', entity: 'b', name: 'Hotel' }] });
  assert.match(hierarchyIssues(ambiguous).join(' '), /ambiguous/);
});

test('cycles, orphan parents and cross-company outlet parents block the structure', () => {
  const data = normalizeHierarchy(setup());
  data.entities[0].parentEntityId = 'b';
  assert.match(hierarchyIssues(data).join(' '), /cycle/);
  data.entities[0].parentEntityId = 'missing';
  assert.match(hierarchyIssues(data).join(' '), /missing/);
  data.entities[0].parentEntityId = '';
  data.outlets[0].entity = 'a';
  assert.match(hierarchyIssues(data).join(' '), /another company/);
});

test('manual and CSV employees share numbering, directory and repeat-import protection', () => {
  const first = addEmployeeRecords(setup(), [person()]);
  assert.equal(first.employeeImport.importedRecords[0].employee_number, 'B-0001');
  assert.throws(() => addEmployeeRecords(first, [person()]), /already added/);
  const csv = serializeCsvRecords([{ ...person(), first_name: 'Sam', email: 'sam@example.test' }]);
  const dryRun = validateEmployeeCsv(csv, first);
  const next = addEmployeeRecords(first, dryRun.readyRecords);
  assert.equal(next.employeeImport.imported, 2);
  assert.equal(next.employeeImport.importedRecords[1].employee_number, 'B-0002');
  const people = tenantEmployees({ code: 'TEST' }, next, emptyWorkspace());
  assert.equal(people[0].outlet, 'cafe');
  assert.equal(people[0].salary, 10000);
  assert.equal(tenantEmployees({ code: 'OTHER' }, setup(), emptyWorkspace()).length, 0);
  assert.equal(validateEmployeeCsv(csv, next).ready, 0);
  const exportedRow = { ...first.employeeImport.importedRecords[0] };
  delete exportedRow._source_identity;
  assert.equal(validateEmployeeCsv(serializeCsvRecords([exportedRow]), next).ready, 0);
});

test('stale CSV ready rows are rechecked after a manual entry, preserving both records', () => {
  const pending = validateEmployeeCsv(serializeCsvRecords([person(), { ...person(), first_name: 'Other' }]), setup());
  const first = addEmployeeRecords(setup(), [person()]);
  const next = addEmployeeRecords(first, pending.readyRecords);
  assert.equal(next.employeeImport.importedRecords.length, 2);
  assert.equal(next.employeeImport.imported, 2);
});

test('invalid manual fields and cross-company assignment cannot save a partial batch', () => {
  const data = setup();
  for (const patch of [{ first_name: '   ' }, { legal_entity_code: 'A' }, { monthly_gross: '-1' }, { email: 'invalid' }, { date_of_joining: '2026-02-30' }, { phone: 'abc' }]) {
    assert.throws(() => addEmployeeRecords(data, [{ ...person(), ...patch }]));
  }
  assert.throws(() => addEmployeeRecords(data, [person(), { ...person(), first_name: '' }]));
  assert.equal(data.employeeImport.importedRecords.length, 0);
});

test('numbering reserves older workspace and sample codes and refuses explicit conflicts', () => {
  const next = addEmployeeRecords(setup(), [person()], ['B-0001']);
  assert.equal(next.employeeImport.importedRecords[0].employee_number, 'B-0002');
  assert.throws(() => addEmployeeRecords(setup(), [{ ...person(), employee_number: 'B-0001' }], ['B-0001']), /already exists/);
});

test('setup export retains parent IDs and both employee entry paths in detached JSON', () => {
  const next = addEmployeeRecords(normalizeHierarchy(setup()), [person()]);
  const snapshot = createSetupExport({ id: 'g', code: 'TEST', name: 'Test Group' }, next, []);
  const reloaded = JSON.parse(JSON.stringify(snapshot));
  assert.equal(reloaded.companySetup.entities[1].parentEntityId, 'a');
  assert.equal(reloaded.companySetup.outlets[1].parentOutletId, 'hotel');
  assert.equal(reloaded.companySetup.employeeImport.importedRecords.length, 1);
  assert.equal(reloaded.backendConnected, false);
  next.entities[0].name = 'Changed';
  assert.equal(snapshot.companySetup.entities[0].name, 'Company A');
});
