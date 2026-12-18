import test from 'node:test';
import assert from 'node:assert/strict';
import { assignableDepartments, departmentCompanies, designationDepartmentOptions, saveDepartment, validateDesignationDepartment } from '../src/departmentAccess.js';
import { addEmployeeRecords } from '../src/employeeOnboarding.js';
import { serializeCsvRecords, validateEmployeeCsv } from '../src/tenantImport.js';

const setup = () => ({
  entities: [{ id: 'a', code: 'A' }, { id: 'b', code: 'B' }],
  departments: [{ id: 1, code: 'OPS', name: 'Operations', cost: 'OPS', active: true, entities: ['A', 'B'] }, { id: 2, code: 'OLD', name: 'Old team', cost: 'OLD', active: false, entities: ['A'] }],
  outlets: [{ id: 'oa', code: 'OA', entity: 'a' }, { id: 'ob', code: 'OB', entity: 'b' }],
  designations: [{ code: 'CREW', name: 'Crew', department: 'Old team' }],
  employeeImport: { imported: 0, importedRecords: [] },
  numbering: { mode: 'entity', keepImported: true, series: [{ entity: 'a', prefix: 'A-', digits: 4, next: 1 }, { entity: 'b', prefix: 'B-', digits: 4, next: 1 }] },
});
const person = (patch = {}) => ({ first_name: 'Sample', last_name: 'Employee', date_of_birth: '1994-03-21', gender: 'other', phone: '9000000001', legal_entity_code: 'A', location_code: 'OA', department_code: 'OPS', designation_code: 'CREW', ...patch });

test('new departments use only checked companies and reject missing, foreign or duplicate scope/code', () => {
  const data = setup(); const values = { name: 'Demo', code: 'demo', cost: 'CC-DEMO', entities: ['B', 'B'] };
  const saved = saveDepartment(data, values);
  assert.deepEqual(saved.departments.at(-1).entities, ['B']);
  assert.equal(saved.departments.at(-1).active, true);
  assert.equal(saved.departments.at(-1).code, 'DEMO');
  assert.equal(data.departments.length, 2);
  for (const patch of [{ entities: [] }, { entities: ['C'] }, { code: 'ops' }, { name: ' ' }, { cost: '' }]) assert.throws(() => saveDepartment(data, { ...values, ...patch }));
});

test('scope edits preserve department identity/status and existing employee/designation records', () => {
  const data = setup(); data.employeeImport = { imported: 1, importedRecords: [person({ employee_number: 'A-0001' })] };
  const employeeBefore = JSON.stringify(data.employeeImport);
  const saved = saveDepartment(data, { name: 'Renamed Operations', code: 'IGNORED', cost: 'CC-OPS', entities: ['B'] }, 'OPS');
  assert.equal(saved.departments[0].id, data.departments[0].id);
  assert.equal(saved.departments[0].code, 'OPS');
  assert.deepEqual(saved.employeeImport, data.employeeImport);
  assert.equal(JSON.stringify(saved.employeeImport), employeeBefore);
  assert.equal(saved.designations, data.designations);
  const inactive = saveDepartment(data, { name: 'Old team', cost: 'OLD', entities: ['B'] }, 'OLD');
  assert.equal(inactive.departments[1].active, false);
  assert.deepEqual(assignableDepartments(saved, 'A'), []);
  assert.equal(assignableDepartments(saved, 'B')[0].code, 'OPS');
});

test('legacy missing scope remains group-wide, explicit empty scope and inactive records are not assignable', () => {
  const data = setup(); data.departments.push({ code: 'LEGACY', name: 'Legacy' }, { code: 'NONE', name: 'No companies', active: true, entities: [] });
  assert.deepEqual(departmentCompanies(data.departments[2], data.entities), ['A', 'B']);
  assert.deepEqual(assignableDepartments(data, 'A').map(item => item.code), ['OPS', 'LEGACY']);
  assert.deepEqual(assignableDepartments(data, 'C'), []);
  assert.deepEqual(departmentCompanies({ entities: ['A', 'FOREIGN', 'A'] }, data.entities), ['A']);
});

test('manual and CSV entry reject inactive/out-of-company departments and retain batch atomicity', () => {
  const data = setup(); data.departments[0].entities = ['B'];
  for (const row of [person(), person({ department_code: 'OLD' })]) {
    const result = validateEmployeeCsv(serializeCsvRecords([row]), data);
    assert.equal(result.ready, 0); assert.match(result.issues[0].problem, /inactive or unavailable/);
    assert.throws(() => addEmployeeRecords(data, [row]), /Department/);
  }
  const valid = person({ first_name: 'Allowed', legal_entity_code: 'B', location_code: 'OB' });
  assert.equal(addEmployeeRecords(data, [valid]).employeeImport.imported, 1);
  assert.throws(() => addEmployeeRecords(data, [valid, person()]), /Department/);
  assert.equal(data.employeeImport.importedRecords.length, 0);
});

test('old employee re-imports are skipped after deactivation while new rows are blocked', () => {
  const saved = addEmployeeRecords(setup(), [person()]);
  saved.departments[0] = { ...saved.departments[0], active: false, entities: ['B'] };
  const before = JSON.stringify(saved.employeeImport);
  const result = validateEmployeeCsv(serializeCsvRecords(saved.employeeImport.importedRecords), saved);
  assert.equal(result.ready, 0); assert.equal(result.errors, 0);
  assert.throws(() => addEmployeeRecords(saved, [person({ first_name: 'New person' })]), /Department/);
  assert.equal(JSON.stringify(saved.employeeImport), before);
});

test('new designations exclude inactive departments but edits may retain their exact existing assignment', () => {
  const data = setup();
  assert.equal(designationDepartmentOptions(data).some(option => option.value === 'Old team'), false);
  const preserved = designationDepartmentOptions(data, 'Old team').find(option => option.value === 'Old team');
  assert.match(preserved.label, /existing assignment/);
  assert.match(validateDesignationDepartment(data, 'Old team'), /active department/);
  assert.equal(validateDesignationDepartment(data, 'Old team', 'Old team'), '');
  assert.equal(validateDesignationDepartment(data, 'Operations', 'Old team'), '');
  assert.ok(validateDesignationDepartment(data, 'Unconfigured', 'Old team'));
  data.departments[0].entities = [];
  assert.ok(validateDesignationDepartment(data, 'Operations'));
});

test('scope and inactive state survive JSON reload without changing unrelated setup data', () => {
  const data = setup(); data.attendance = [{ employee: 'retained' }];
  const saved = saveDepartment(data, { name: 'Operations', cost: 'OPS', entities: ['B'] }, 'OPS');
  const reloaded = JSON.parse(JSON.stringify(saved));
  assert.deepEqual(assignableDepartments(reloaded, 'A'), []);
  assert.deepEqual(assignableDepartments(reloaded, 'B').map(item => item.code), ['OPS']);
  assert.deepEqual(reloaded.attendance, data.attendance);
  assert.deepEqual(reloaded.designations, data.designations);
});
