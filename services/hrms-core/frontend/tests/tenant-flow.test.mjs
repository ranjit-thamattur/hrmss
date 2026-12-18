import test from 'node:test';
import assert from 'node:assert/strict';
import { assignImportedEmployeeCodes, parseCsvRecords, serializeCsvRecords, validateEmployeeCsv } from '../src/tenantImport.js';
import { emptyWorkspace, nextEmployeeCode, payrollRows, rolePages, tenantEmployees } from '../src/tenantWorkspaceModel.js';

const setup = { entities: [{ id: 'company-a', code: 'A', short: 'Company A' }], outlets: [{ id: 'outlet-a', code: 'OA', entity: 'company-a' }], departments: [{ code: 'OPS' }], designations: [{ code: 'ASC' }], employeeImport: { importedRecords: [] }, numbering: { mode: 'entity', series: [{ entity: 'company-a', prefix: 'A-', next: 1, digits: 5 }] } };
const header = 'employee_number,first_name,last_name,date_of_birth,gender,phone,legal_entity_code,location_code,department_code,designation_code,monthly_gross';
const valid = `${header}\r\nA-00001,Alex,Demo,1994-03-21,other,9000000001,A,OA,OPS,ASC,30000\r\n`;

test('CSV handles quotes, BOM and line breaks without losing field values', () => {
  assert.deepEqual(parseCsvRecords('\uFEFFname,description\r\n"Example, Ltd","First line\nSecond line"\r\n'), [{ name: 'Example, Ltd', description: 'First line\nSecond line' }]);
  assert.throws(() => parseCsvRecords('name\n"unfinished'), /not closed/);
});
test('employee imports reject a foreign company and can revalidate a corrected row', () => {
  const invalid = validateEmployeeCsv(valid.replace(',A,OA,', ',B,OA,'), setup);
  assert.equal(invalid.ready, 0);
  assert.equal(invalid.errors, 1);
  assert.equal(validateEmployeeCsv(valid, setup).ready, 1);
  assert.throws(() => validateEmployeeCsv('name\nAlex', setup), /Missing required column/);
  const corrected = invalid.sourceRecords.map(record => ({ ...record, legal_entity_code: 'A' }));
  assert.equal(validateEmployeeCsv(serializeCsvRecords(corrected), setup).ready, 1);
});

test('import numbering follows the selected series and remains idempotent after renumbering', () => {
  const configured = { ...setup, numbering: { ...setup.numbering, keepImported: false } };
  const original = validateEmployeeCsv(valid.replace('A-00001,Alex', 'OLD-42,Alex'), configured).readyRecords;
  const assigned = assignImportedEmployeeCodes(configured, original);
  assert.equal(assigned[0].employee_number, 'A-00001');
  assert.equal(validateEmployeeCsv(serializeCsvRecords(original), { ...configured, employeeImport: { importedRecords: assigned } }).ready, 0);
});
test('imported records feed the directory and repeated imports are skipped', () => {
  const result = validateEmployeeCsv(valid, setup);
  const populated = { ...setup, employeeImport: { importedRecords: result.readyRecords } };
  const people = tenantEmployees({ code: 'GROUP' }, populated, emptyWorkspace());
  assert.equal(people[0].entity, 'company-a');
  assert.equal(people[0].salary, 30000);
  assert.equal(validateEmployeeCsv(valid, populated).ready, 0);
  assert.equal(tenantEmployees({ code: 'OTHER' }, setup, emptyWorkspace()).length, 0);
});

test('outlets with the same code stay matched to their own company', () => {
  const multiCompany = { ...setup, entities: [...setup.entities, { id: 'company-b', code: 'B' }], outlets: [...setup.outlets, { id: 'outlet-b', code: 'OA', entity: 'company-b' }], employeeImport: { importedRecords: [{ employee_number: 'B-00001', first_name: 'Taylor', legal_entity_code: 'B', location_code: 'OA' }] } };
  assert.equal(tenantEmployees({ code: 'GROUP' }, multiCompany, emptyWorkspace())[0].outlet, 'outlet-b');
  assert.equal(validateEmployeeCsv(valid.replace('30000', 'invalid'), setup).ready, 0);
});
test('payroll requires period inputs and snapshots use the entered values', () => {
  const people = [{ id: 'person-a', name: 'Alex', entity: 'company-a', status: 'Active' }];
  assert.equal(payrollRows(people, [], '2026-11')[0].issue, 'Monthly input missing');
  const input = { employee: 'person-a', month: '2026-11', gross: 30000, additions: 1000, deductions: 500 };
  assert.equal(payrollRows(people, [input], '2026-11')[0].net, 30500);
  assert.equal(payrollRows(people, [{ ...input, deductions: 40000 }], '2026-11')[0].issue, 'Negative net pay');
  assert.equal(payrollRows(people, [{ ...input, gross: 'invalid' }], '2026-11')[0].issue, 'Invalid payroll amount');
  assert.equal(payrollRows([{ ...people[0], status: 'Exited' }], [input], '2026-11').length, 0);
});
test('numbering avoids existing codes and employee navigation excludes admin screens', () => {
  assert.equal(nextEmployeeCode({ code: 'GROUP' }, setup, [{ code: 'A-00001' }], 'company-a'), 'A-00002');
  const groupNumbering = { ...setup, numbering: { mode: 'group', groupSeries: { prefix: 'TEAM-', digits: 4, next: 12 } } };
  assert.equal(nextEmployeeCode({ code: 'GROUP' }, groupNumbering, [{ code: 'TEAM-0012' }], 'company-a'), 'TEAM-0013');
  assert.ok(rolePages.employee.includes('W25'));
  for (const id of ['W4', 'W6', 'W12', 'W13', 'W26']) assert.ok(!rolePages.employee.includes(id));
});
