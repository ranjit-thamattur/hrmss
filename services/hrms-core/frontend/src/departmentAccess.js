// Department availability applies to new assignments, never to historical records.
export function departmentCompanies(department, entities) {
  const configured = new Set(entities.map(entity => entity.code));
  // Older snapshots omitted scope; preserve their previous group-wide availability.
  return [...new Set((Array.isArray(department.entities) ? department.entities : [...configured]).filter(code => configured.has(code)))];
}

export function assignableDepartments(setup, entityCode) {
  if (entityCode !== undefined && !setup.entities.some(entity => entity.code === entityCode)) return [];
  return setup.departments.filter(department => department.active !== false &&
    (entityCode === undefined ? departmentCompanies(department, setup.entities).length > 0 : departmentCompanies(department, setup.entities).includes(entityCode)));
}

export function saveDepartment(setup, values, existingCode) {
  const existing = existingCode === undefined ? null : setup.departments.find(item => item.code === existingCode);
  if (existingCode !== undefined && !existing) throw new Error('Department no longer exists. Reopen the form.');
  const name = String(values.name || '').trim();
  const code = existing?.code || String(values.code || '').trim().toUpperCase();
  const cost = String(values.cost || '').trim();
  if (!name || !code || !cost) throw new Error('Department name, code and cost centre are required.');
  if (setup.departments.some(item => item !== existing && item.code.toUpperCase() === code.toUpperCase())) throw new Error('That department code already exists.');
  const companies = [...new Set(Array.isArray(values.entities) ? values.entities : [])];
  if (!companies.length) throw new Error('Select at least one company. Use Turn off to disable the department across the group.');
  if (companies.some(code => !setup.entities.some(entity => entity.code === code))) throw new Error('Select companies from this group only.');
  const department = { ...(existing || { id: crypto.randomUUID(), active: true }), name, code, cost, entities: companies };
  return { ...setup, departments: existing ? setup.departments.map(item => item === existing ? department : item) : [...setup.departments, department] };
}

export function designationDepartmentOptions(setup, current = '') {
  const names = [...new Set(assignableDepartments(setup).map(item => item.name))];
  const options = [{ value: '', label: 'Select department' }, ...names.map(name => ({ value: name, label: name }))];
  if (current && !names.includes(current)) options.push({ value: current, label: `${current} (existing assignment; unavailable for new assignments)` });
  return options;
}

export function validateDesignationDepartment(setup, next, current = '') {
  if (current && next === current) return '';
  if (!assignableDepartments(setup).some(item => item.name === next)) return 'Choose an active department available to at least one company.';
  return '';
}
