import { withEmploymentType } from './employmentTypes.js';

// A frontend handoff snapshot, not an API request or a database seed.
export function createSetupExport(group, data, checks, exportedAt = new Date().toISOString()) {
  const source = group || { name: data.groupName || 'Hotel Vivek Group', code: data.groupCode || 'HV' };
  const groupFields = ['id', 'name', 'code', 'industry', 'domain', 'country', 'city', 'currency', 'timezone', 'fiscal', 'language', 'appName', 'logo', 'accent', 'navigation', 'density', 'welcome', 'modules', 'admin', 'email'];
  const setupFields = ['entities', 'outlets', 'registrations', 'banks', 'departments', 'designations', 'grades', 'employmentTypes', 'numbering', 'holidays', 'holidayCoverage', 'shifts', 'weeklyOffs', 'users', 'categories'];
  const snapshot = {
    format: 'peak-hrms.setup-preview',
    schemaVersion: 1,
    exportedAt,
    mode: 'frontend-mock',
    backendConnected: false,
    group: Object.fromEntries(groupFields.filter(key => source[key] !== undefined).map(key => [key, source[key]])),
    companySetup: {
      ...Object.fromEntries(setupFields.filter(key => data[key] !== undefined).map(key => [key, data[key]])),
      employeeImport: Object.fromEntries(['file', 'checked', 'total', 'ready', 'errors', 'imported', 'importedRecords'].filter(key => data.employeeImport?.[key] !== undefined).map(key => [key, data.employeeImport[key]])),
      previewStatus: data.live ? 'live' : 'draft',
      goLiveDate: data.goLiveDate || null,
    },
    review: {
      ready: checks.every(item => item.pass) && Boolean(data.goLiveDate),
      blockerCount: checks.filter(item => !item.pass).length,
      checks: checks.map(({ label, detail, pass, step }) => ({ label, detail, pass, step })),
    },
  };
  // Older local records can still contain the display name in either employment field.
  const employees = snapshot.companySetup.employeeImport;
  if (employees.importedRecords) {
    employees.importedRecords = employees.importedRecords.map(record => withEmploymentType(data, record));
  }
  // Detach the export from mutable React state before passing it to a consumer.
  return JSON.parse(JSON.stringify(snapshot));
}

export function downloadSetupExport(snapshot) {
  const code = String(snapshot.group.code || 'group').toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'group';
  const filename = `${code}-company-setup-mock-${snapshot.exportedAt.slice(0, 10)}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2) + '\n'], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  try { anchor.click(); } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}
