import { withEmploymentType } from './employmentTypes.js';
import { nextEmployeeCode } from './tenantWorkspaceModel.js';
import { assignableDepartments } from './departmentAccess.js';
import { employeePersonalIssues, normaliseBirthDate, PERSONAL_FIELDS } from './employeePersonalDetails.js';

// Local preview import: file contents never leave the browser.
export function serializeCsvRecords(records) {
  if (!records.length) return '';
  const headers = [...new Set(records.flatMap(record => Object.keys(record)))];
  const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return [headers, ...records.map(record => headers.map(key => record[key]))].map(row => row.map(quote).join(',')).join('\r\n');
}

const identity = record => record._source_identity || record.employee_number || [record.legal_entity_code, record.first_name, record.last_name, record.email, record.phone].join('|');

export function assignImportedEmployeeCodes(setup, records) {
  const used = (setup.employeeImport?.importedRecords || []).map(record => ({ code: record.employee_number }));
  if (setup.numbering?.keepImported !== false) used.push(...records.filter(record => record.employee_number).map(record => ({ code: record.employee_number })));
  return records.map(record => {
    const entity = setup.entities.find(item => item.code === record.legal_entity_code)?.id;
    const code = setup.numbering?.keepImported !== false && record.employee_number ? record.employee_number : nextEmployeeCode({ code: setup.groupCode || 'HV' }, setup, used, entity);
    used.push({ code });
    return { ...record, employee_number: code, _source_identity: identity(record) };
  });
}
export function parseCsvRecords(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n' || char === '\r')) {
      row.push(cell.trim()); cell = '';
      if (char !== ',') { if (row.some(Boolean)) rows.push(row); row = []; if (char === '\r' && input[index + 1] === '\n') index++; }
    } else cell += char;
  }
  if (quoted) throw new Error('A quoted CSV field is not closed. Correct the file and try again.');
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  const headers = rows.shift() || [];
  return rows.map(values => Object.fromEntries(headers.map((key, column) => [key, values[column] || ''])));
}

export function validateEmployeeCsv(text, setup) {
  const records = parseCsvRecords(text);
  const headerLine = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] || '';
  for (const key of [...PERSONAL_FIELDS, 'legal_entity_code', 'location_code', 'department_code', 'designation_code']) {
    if (!records.length && !headerLine.split(',').includes(key) || records.length && !(key in records[0])) throw new Error(`Missing required column: ${key}`);
  }
  const issues = [], readyRecords = [];
  const imported = new Set((setup.employeeImport?.importedRecords || []).flatMap(record => [identity(record), record.employee_number].filter(Boolean)));
  records.forEach((record, index) => {
    // A re-import must not invalidate or modify employees assigned before a department was disabled/re-scoped.
    if (imported.has(identity(record)) || (record.employee_number && imported.has(record.employee_number))) return;
    const fail = (column, problem) => issues.push({ id: index + 2, employee: `${record.first_name} ${record.last_name || ''}`.trim(), column, problem, suggestion: 'Correct source file and upload again' });
    const before = issues.length;
    let employee;
    try {
      employee = withEmploymentType(setup, record);
    } catch (error) {
      fail('employment_type_code', error.message);
    }
    for (const issue of employeePersonalIssues(record)) fail(issue.column, issue.problem);
    if (record.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) fail('email', 'Enter a valid email address.');
    if (record.date_of_joining && (!/^\d{4}-\d{2}-\d{2}$/.test(record.date_of_joining) || Number.isNaN(Date.parse(record.date_of_joining)) || new Date(record.date_of_joining).toISOString().slice(0, 10) !== record.date_of_joining)) fail('date_of_joining', 'Enter a valid joining date (YYYY-MM-DD).');
    const entity = setup.entities.find(item => item.code === record.legal_entity_code);
    if (!entity) fail('legal_entity_code', 'Company code is not in this group.');
    if (!setup.outlets.some(item => item.code === record.location_code && item.entity === entity?.id && item.status !== 'Inactive')) fail('location_code', 'Outlet is missing, inactive or belongs to a different company.');
    if (!assignableDepartments(setup, record.legal_entity_code).some(item => item.code === record.department_code)) fail('department_code', 'Department is missing, inactive or unavailable to this company.');
    if (!setup.designations.some(item => item.code === record.designation_code)) fail('designation_code', 'Designation code is not configured.');
    if (record.monthly_gross && (!Number.isFinite(Number(record.monthly_gross)) || Number(record.monthly_gross) < 0)) fail('monthly_gross', 'Monthly gross must be a non-negative number.');
    if (issues.length === before && !imported.has(identity(record)) && !(record.employee_number && imported.has(record.employee_number))) {
      readyRecords.push({ ...employee, date_of_birth: normaliseBirthDate(record.date_of_birth) }); imported.add(identity(record));
      if (record.employee_number) imported.add(record.employee_number);
    }
  });
  return { total: records.length, ready: readyRecords.length, errors: new Set(issues.map(item => item.id)).size, issues, readyRecords, sourceRecords: records };
}
