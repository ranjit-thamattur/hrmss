import { assignImportedEmployeeCodes, serializeCsvRecords, validateEmployeeCsv } from './tenantImport.js';

// Both entry paths use this function; neither writes to an API.
export function addEmployeeRecords(setup, records, reservedCodes = []) {
  const cleaned = records.map(record => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])));
  const result = validateEmployeeCsv(serializeCsvRecords(cleaned), setup);
  if (result.errors) throw new Error(result.issues.map(item => `Row ${item.id}: ${item.problem}`).join(' '));
  if (!result.ready) throw new Error('These employees are already added. No duplicate records were created.');
  const existing = setup.employeeImport?.importedRecords || [];
  const numberingSetup = { ...setup, employeeImport: { ...setup.employeeImport, importedRecords: [...existing, ...reservedCodes.map(employee_number => ({ employee_number }))] } };
  const assigned = assignImportedEmployeeCodes(numberingSetup, result.readyRecords);
  const used = new Set([...existing.map(item => item.employee_number), ...reservedCodes]);
  for (const record of assigned) {
    if (used.has(record.employee_number)) throw new Error(`Employee number ${record.employee_number} already exists.`);
    used.add(record.employee_number);
  }
  return { ...setup, employeeImport: { ...setup.employeeImport, imported: Number(setup.employeeImport?.imported || 0) + assigned.length, importedRecords: [...existing, ...assigned] } };
}
