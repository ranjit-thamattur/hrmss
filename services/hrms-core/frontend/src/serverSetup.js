// PEAKHRMS-221: with the HRMS API switched on, the company setup comes from the database and is saved to it at every step.
// Without the API (hosted S3 demo) nothing here is used and the screens keep their browser-only preview.
import { apiSettings, loadSetup, submitSetup } from './hrmsApi.js';

export const serverMode = () => apiSettings().enabled;

// The starting point when the server is used: nothing invented, so the screens show only what is saved.
export function emptyServerSetup() {
  return {
    groupName: 'Hotel Vivek Group', groupCode: 'HV', fromServer: true,
    entities: [], outlets: [], registrations: [], banks: [], departments: [], designations: [], grades: [], employmentTypes: [],
    numbering: { mode: 'entity', keepImported: true, series: [] },
    holidays: [], holidayCoverage: false, shifts: [], weeklyOffs: [], users: [],
    employeeImport: { file: '', checked: false, total: 0, ready: 0, errors: 0, imported: 0, importedRecords: [] },
    live: false, goLiveDate: new Date().toISOString().slice(0, 10),
  };
}

// The server's companySetup -> the wizard's data. Things the server does not keep (users: Cognito; employees: their own
// import) stay as they are in the screen.
export function fromServer(doc, current) {
  const cs = doc?.companySetup || {};
  const base = emptyServerSetup();
  const pick = key => Array.isArray(cs[key]) ? cs[key] : base[key];
  return {
    ...base,
    groupName: current?.groupName || base.groupName, groupCode: current?.groupCode || base.groupCode,
    entities: pick('entities').map(e => ({ ...e, signatories: e.signatories || [] })),
    outlets: pick('outlets'), registrations: pick('registrations'), banks: pick('banks'), departments: pick('departments'),
    designations: pick('designations'), grades: pick('grades'), employmentTypes: pick('employmentTypes'),
    numbering: { keepImported: true, ...(cs.numbering || base.numbering) },
    holidays: pick('holidays'), holidayCoverage: Boolean(cs.holidayCoverage), shifts: pick('shifts'), weeklyOffs: pick('weeklyOffs'),
    users: current?.users || [], employeeImport: current?.employeeImport || base.employeeImport,
    live: Boolean(cs.live), goLiveDate: cs.goLiveDate || current?.goLiveDate || base.goLiveDate,
    savedOnServer: Boolean(doc?.saved),
  };
}

export async function fetchServerSetup(current) {
  return fromServer(await loadSetup(), current);
}

// Save the whole wizard (the server updates what is already there and adds what is new), then read it back,
// so the screen always shows exactly what the database holds.
export async function saveToServer(snapshot, current) {
  const result = await submitSetup(snapshot, { save: true });
  if (!result.saved) return { result, data: null };
  return { result, data: await fetchServerSetup(current) };
}
