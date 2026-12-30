import test from 'node:test';
import assert from 'node:assert/strict';
import { birthDateProblem, employeeBirthDateProblem, joiningDateProblem, employeePersonalIssues, localToday, normaliseBirthDate, PERSONAL_FIELDS, updateEmployeePersonalDetails } from '../src/employeePersonalDetails.js';
import { addEmployeeRecords } from '../src/employeeOnboarding.js';
import { serializeCsvRecords, validateEmployeeCsv } from '../src/tenantImport.js';
import { createSetupExport } from '../src/tenantSetupExport.js';
import { tenantEmployees, emptyWorkspace } from '../src/tenantWorkspaceModel.js';

const setup = () => ({
  entities: [{ id: 'slh', code: 'SLH', name: 'Demo Employer' }], outlets: [{ id: 'hsl', entity: 'slh', code: 'HSL' }],
  departments: [{ code: 'FB', name: 'Food and Beverage', active: true, entities: ['SLH'] }], designations: [{ code: 'STW' }],
  numbering: { mode: 'entity', keepImported: true, series: [{ entity: 'slh', prefix: 'SLH-', digits: 4, next: 1 }] }, employeeImport: { imported: 0, importedRecords: [] },
});
const asha = () => ({ first_name: 'Asha', last_name: 'Demo', date_of_birth: '1994-03-21', gender: 'female', phone: '9000000001', date_of_joining: '2026-04-01', legal_entity_code: 'SLH', location_code: 'HSL', department_code: 'FB', designation_code: 'STW' });

test('all five personal fields are mandatory, including whitespace-only values', () => {
  assert.deepEqual(employeePersonalIssues(asha()), []);
  for (const field of PERSONAL_FIELDS) for (const value of ['', '   ']) {
    assert.ok(employeePersonalIssues({ ...asha(), [field]: value }).some(issue => issue.column === field), field);
    assert.throws(() => addEmployeeRecords(setup(), [{ ...asha(), [field]: value }]));
  }
});

test('DOB accepts ISO and DD-MM-YYYY, normalises unambiguously and rejects calendar rollovers', () => {
  assert.equal(normaliseBirthDate('1994-03-21'), '1994-03-21');
  assert.equal(normaliseBirthDate('21-03-1994'), '1994-03-21');
  assert.equal(normaliseBirthDate('2000-02-29'), '2000-02-29');
  for (const date of ['1994-02-29', '31-04-1994', '03/21/1994', '1994-13-01', '1994-3-21', 'not a date']) {
    assert.equal(normaliseBirthDate(date), '', date);
    assert.ok(employeePersonalIssues({ ...asha(), date_of_birth: date }).some(issue => issue.column === 'date_of_birth'));
  }
});

test('PEAKHRMS-249 accepts 1 January 1900 through today inclusive, using the local calendar', () => {
  const today = localToday(new Date(2026, 11, 24, 0, 5));
  assert.equal(today, '2026-12-24');
  for (const date of ['1900-01-01', '24-12-2026', '2026-12-24']) assert.equal(birthDateProblem(date, today), '');
  assert.match(birthDateProblem('2026-12-25', today), /future/);
  assert.match(birthDateProblem('31-12-1899', today), /1900/);
});

test('PEAKHRMS-249 rejects out-of-range DOBs on add, CSV and edit without changing saved details', () => {
  const saved = addEmployeeRecords(setup(), [asha()]);
  const employee = saved.employeeImport.importedRecords[0];
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const iso = localToday(tomorrow);
  for (const [dob, message] of [[iso, /future/], [iso.split('-').reverse().join('-'), /future/], ['1899-12-31', /1900/]]) {
    const row = { ...asha(), date_of_birth: dob };
    assert.throws(() => addEmployeeRecords(setup(), [row]), message);
    const csv = validateEmployeeCsv(serializeCsvRecords([row]), setup());
    assert.equal(csv.ready, 0);
    assert.match(csv.issues.find(issue => issue.column === 'date_of_birth').problem, message);
    assert.throws(() => updateEmployeePersonalDetails(saved, employee.employee_number, row), message);
    assert.equal(saved.employeeImport.importedRecords[0].date_of_birth, asha().date_of_birth);
  }
});

test('gender wire values are strictly lowercase female, male or other', () => {
  for (const gender of ['female', 'male', 'other']) assert.deepEqual(employeePersonalIssues({ ...asha(), gender }), []);
  for (const gender of ['Female', 'Male', 'F', 'M', 'unknown']) {
    const result = validateEmployeeCsv(serializeCsvRecords([{ ...asha(), gender }]), setup());
    assert.equal(result.ready, 0); assert.ok(result.issues.some(issue => issue.column === 'gender'));
  }
});

test('phone is required and validates digits rather than accepting punctuation-only numbers', () => {
  for (const phone of ['-------', '123', 'hello', '+1234567890123456']) assert.ok(employeePersonalIssues({ ...asha(), phone }).some(issue => issue.column === 'phone'));
  assert.deepEqual(employeePersonalIssues({ ...asha(), phone: '+91 90000 00001' }), []);
});

test('manual and CSV records retain DOB/gender at the requested JSON path after storage round trip', () => {
  const manual = addEmployeeRecords(setup(), [asha()]);
  const csv = validateEmployeeCsv(serializeCsvRecords([{ ...asha(), first_name: 'CSV', date_of_birth: '21-03-1994', gender: 'other' }]), manual);
  assert.equal(csv.ready, 1); assert.equal(csv.sourceRecords[0].date_of_birth, '21-03-1994');
  assert.equal(csv.readyRecords[0].date_of_birth, '1994-03-21');
  const saved = JSON.parse(JSON.stringify(addEmployeeRecords(manual, csv.readyRecords)));
  const snapshot = createSetupExport({ code: 'HV' }, saved, []);
  assert.deepEqual(snapshot.companySetup.employeeImport.importedRecords.map(record => [record.first_name, record.date_of_birth, record.gender]), [['Asha', '1994-03-21', 'female'], ['CSV', '1994-03-21', 'other']]);
  assert.equal(tenantEmployees({ code: 'HV' }, saved, emptyWorkspace())[0].date_of_birth, '1994-03-21');
  assert.equal(tenantEmployees({ code: 'HV' }, saved, emptyWorkspace())[0].gender, 'female');
  assert.equal(snapshot.companySetup.employeeImport.sourceRecords, undefined);
});

test('CSV missing headers and invalid rows block import, and corrected rows can be revalidated', () => {
  for (const field of ['date_of_birth', 'gender', 'last_name', 'phone']) {
    const missing = asha(); delete missing[field];
    assert.throws(() => validateEmployeeCsv(serializeCsvRecords([missing]), setup()), new RegExp('Missing required column: ' + field));
  }
  const wrong = { ...asha(), date_of_birth: '31-02-1994', gender: 'Female' };
  const result = validateEmployeeCsv(serializeCsvRecords([wrong]), setup());
  assert.equal(result.errors, 1); assert.equal(result.ready, 0);
  assert.equal(validateEmployeeCsv(serializeCsvRecords([asha()]), setup()).ready, 1);
  assert.throws(() => addEmployeeRecords(setup(), [asha(), { ...asha(), first_name: 'Invalid', gender: 'Female' }]));
});

test('personal backfill preserves historical employment/numbering even when the department is inactive', () => {
  const saved = addEmployeeRecords(setup(), [asha()]);
  saved.departments[0].active = false;
  const before = saved.employeeImport.importedRecords[0];
  const next = updateEmployeePersonalDetails(saved, before.employee_number, { ...asha(), date_of_birth: '22-03-1994', gender: 'other' });
  const after = next.employeeImport.importedRecords[0];
  assert.equal(after.date_of_birth, '1994-03-22'); assert.equal(after.gender, 'other');
  for (const key of ['employee_number', 'legal_entity_code', 'location_code', 'department_code', 'designation_code', 'date_of_joining', '_source_identity']) assert.equal(after[key], before[key]);
  assert.equal(saved.employeeImport.importedRecords[0].date_of_birth, '1994-03-21');
  assert.equal(next.employeeImport.imported, saved.employeeImport.imported);
  assert.throws(() => updateEmployeePersonalDetails(saved, before.employee_number, { ...asha(), gender: '' }));
});

test('duplicate import handling is preserved with the new fields and no DOB/gender is invented for legacy records', () => {
  const saved = addEmployeeRecords(setup(), [asha()]);
  assert.equal(validateEmployeeCsv(serializeCsvRecords(saved.employeeImport.importedRecords), saved).ready, 0);
  const legacy = { employee_number: 'LEGACY', first_name: 'Existing' };
  assert.ok(employeePersonalIssues(legacy).some(issue => issue.column === 'date_of_birth'));
  assert.equal(legacy.date_of_birth, undefined); assert.equal(legacy.gender, undefined);
});

test('Step 9 and CSV use Step 5 codes while leave coverage sees the names', () => {
  const data = { ...setup(), employmentTypes: ['Permanent', 'Probation', 'Contract', 'Trainee', 'Intern', 'Part-time'] };
  const codes = ['PERM', 'PROB', 'CON', 'TRN', 'INT', 'PART'];
  const rows = data.employmentTypes.map((name, i) => ({
    ...asha(), employee_number: 'E' + i, employment_type_code: i % 2 ? codes[i] : name,
  }));
  const csv = validateEmployeeCsv(serializeCsvRecords(rows), data);
  assert.deepEqual(csv.readyRecords.map(row => row.employment_type_code), codes);
  const saved = addEmployeeRecords(data, [asha(), ...rows]);
  const exported = createSetupExport(null, saved, []).companySetup.employeeImport.importedRecords;
  assert.deepEqual(exported.slice(1).map(row => row.employment_type_code), codes);
  assert.equal(exported[1].date_of_joining, '2026-04-01');
  assert.deepEqual(tenantEmployees({}, saved, emptyWorkspace()).slice(1).map(p => p.employmentType), data.employmentTypes);
  const invalid = validateEmployeeCsv(serializeCsvRecords([{ ...asha(), employment_type_code: 'Unknown' }]), data);
  assert.equal(invalid.issues[0].column, 'employment_type_code');
});

test('older labels are exported as codes and Step 9 can change and clear both representations', () => {
  const saved = addEmployeeRecords({ ...setup(), employmentTypes: ['Permanent', 'Contract'] }, [asha()]);
  const original = saved.employeeImport.importedRecords[0];
  original.employment_type = 'Permanent';
  original.employment_type_code = 'Permanent';
  const exported = data => createSetupExport(null, data, []).companySetup.employeeImport.importedRecords[0];
  assert.equal(exported(saved).employment_type_code, 'PERM');
  assert.equal(original.employment_type_code, 'Permanent');
  const changed = updateEmployeePersonalDetails(saved, original.employee_number, { ...asha(), employment_type_code: 'CON' });
  assert.equal(exported(changed).employment_type_code, 'CON');
  const cleared = updateEmployeePersonalDetails(saved, original.employee_number, { ...asha(), employment_type_code: '' });
  assert.equal(exported(cleared).employment_type_code, undefined);
  assert.equal(exported(cleared).employment_type, undefined);
  assert.equal(exported(cleared).employee_number, original.employee_number);
  assert.equal(tenantEmployees({}, cleared, emptyWorkspace())[0].employmentType, 'Unspecified');
});

test('257 add, edit and CSV reject a pre-1950 start or joining before 18 with the server reason', () => {
  const saved = addEmployeeRecords(setup(), [asha()]);
  const [person] = saved.employeeImport.importedRecords;
  for (const [date, message] of [
    ['1920-05-01', 'Joining date 1920-05-01 is before 1950. Check the date.'],
    ['2012-03-20', 'Joining date 2012-03-20 is before this person turned 18 (date of birth 1994-03-21). Check both dates.'],
  ]) {
    const row = { ...asha(), date_of_joining: date };
    assert.throws(() => addEmployeeRecords(setup(), [row]), error => error.message.includes(message));
    assert.throws(() => updateEmployeePersonalDetails(saved, person.employee_number, row), { message });
    const csv = validateEmployeeCsv(serializeCsvRecords([row]), setup());
    assert.equal(csv.ready, 0);
    assert.equal(csv.issues.find(issue => issue.column === 'date_of_joining').problem, message);
  }
  const updated = updateEmployeePersonalDetails(saved, person.employee_number, { ...asha(), date_of_joining: '2012-03-21' });
  assert.equal(updated.employeeImport.importedRecords[0].date_of_joining, '2012-03-21');
  assert.equal(person.date_of_joining, '2026-04-01');
});

test('257 checks minimum age today, the 1950 boundary and leap-day birthdays', () => {
  assert.match(employeeBirthDateProblem('2015-01-01', '2026-12-28'), /under 18/);
  assert.equal(employeeBirthDateProblem('2008-12-28', '2026-12-28'), '');
  assert.equal(joiningDateProblem('1950-01-01', '1932-01-01'), '');
  assert.match(joiningDateProblem('2022-02-28', '29-02-2004'), /turned 18/);
  assert.equal(joiningDateProblem('2022-03-01', '29-02-2004'), '');
});
