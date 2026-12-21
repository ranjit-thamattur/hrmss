// Match setup_submit.py's Step 5 codes. Keep names for presentation and leave rules.
const standardCodes = new Map([
  ['permanent', 'PERM'], ['probation', 'PROB'], ['contract', 'CON'],
  ['trainee', 'TRN'], ['intern', 'INT'],
]);

export function employmentTypeCode(name) {
  return standardCodes.get(name.toLowerCase()) || name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'X';
}

export function configuredTypes(setup) {
  return (setup.employmentTypes || []).map(type => {
    const label = typeof type === 'string' ? type : type.name;
    return { label, value: type.code || employmentTypeCode(label) };
  });
}

export function employeeType(setup, record) {
  const raw = String(record.employment_type_code || record.employment_type || '').trim();
  if (!raw || raw === 'Unspecified') return { value: '', label: 'Unspecified' };
  const types = configuredTypes(setup);
  const match = types.find(type => type.value === raw.toUpperCase())
    || types.find(type => type.label.toLowerCase() === raw.toLowerCase());
  return match || { value: raw, label: raw, unavailable: true };
}

export function employmentTypeField(setup, record) {
  const current = employeeType(setup, record);
  const options = [{ value: '', label: 'Unspecified' }, ...configuredTypes(setup)];
  if (current.unavailable) options.push({ ...current, label: current.label + ' (unavailable)' });
  return { name: 'employment_type_code', label: 'Employment type', type: 'select', value: current.value, options };
}

export class EmploymentTypeError extends Error {}

export function withEmploymentType(setup, record) {
  const type = employeeType(setup, record);
  if (type.unavailable) {
    throw new EmploymentTypeError('Employment type "' + type.label + '" is missing from Step 5. Configure it or change or clear the employee’s type in Step 9.');
  }
  const next = { ...record };
  delete next.employment_type;
  if (type.value) next.employment_type_code = type.value;
  else delete next.employment_type_code;
  return next;
}

export function setEmploymentType(setup, record, value) {
  return withEmploymentType(setup, { ...record, employment_type_code: value, employment_type: '' });
}

export function saveEmploymentType(setup, input, previous) {
  const name = input.trim();
  if (!name || name.toLowerCase() === 'unspecified') throw new Error('Enter an employment type name.');
  const code = previous?.code || employmentTypeCode(name);
  const conflict = configuredTypes(setup).find(type => type.label !== (previous?.name || previous) && (type.value === code || type.label.toLowerCase() === name.toLowerCase()));
  if (conflict) throw new Error('Type code ' + code + ' already belongs to ' + conflict.label + '. Choose a different name.');
  const updated = previous?.name ? { ...previous, name } : name;
  const employmentTypes = previous
    ? setup.employmentTypes.map(type => type === previous ? updated : type)
    : [...setup.employmentTypes, name];
  const next = { ...setup, employmentTypes };
  if (!previous) return next;
  const records = setup.employeeImport.importedRecords.map(record =>
    employeeType(setup, record).label === (previous.name || previous) ? setEmploymentType(next, record, code) : record);
  return { ...next, employeeImport: { ...setup.employeeImport, importedRecords: records } };
}
