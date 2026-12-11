import { hotelClient } from './tenantPreviewDefaults.js';
import { createTenantSetup } from './tenantSetupDefaults.js';
import { emptyWorkspace, tenantEmployees } from './tenantWorkspaceModel.js';

export const HOTEL_WORKSPACE_KEY = 'peak-hotel-vivek-workspace-v1';
export const HOTEL_BACKUP_KEY = 'peak-hotel-vivek-reset-backup-v1';
export const HOTEL_RESET_KEYS = [HOTEL_WORKSPACE_KEY, 'peak-tenant-onboarding-v3', 'peak-brain-conversations-v2', 'peak-attendance-leave-v1:hotel-vivek', 'peak-registration-renewals-v1:hotel-vivek', 'peak-registration-renewals-v1:hotel'];
const copy = value => JSON.parse(JSON.stringify(value));

export function blankHotelWorkspace() {
  return { ...copy(hotelClient), setupData: createTenantSetup(hotelClient), workspaceData: emptyWorkspace() };
}

function validClient(client) {
  const setup = client?.setupData;
  return client?.id === 'hotel-vivek' && Array.isArray(client.entities) && setup &&
    ['entities', 'outlets', 'registrations', 'banks', 'departments', 'designations', 'grades', 'employmentTypes', 'holidays', 'shifts', 'weeklyOffs', 'users'].every(key => Array.isArray(setup[key])) &&
    setup.numbering && setup.employeeImport && client.workspaceData && Object.keys(emptyWorkspace()).every(key => Array.isArray(client.workspaceData[key]));
}

export function saveHotelWorkspace(client, storage = globalThis.localStorage) {
  if (!validClient(client)) throw new Error('The Hotel Vivek workspace data is invalid. It has not been saved.');
  storage.setItem(HOTEL_WORKSPACE_KEY, JSON.stringify({ schemaVersion: 1, client }));
}

function restoreRaw(storage, values) {
  for (const key of HOTEL_RESET_KEYS) values[key] === null ? storage.removeItem(key) : storage.setItem(key, values[key]);
}

// Archive before resetting. Only the exact Hotel Vivek keys above are touched.
export function resetHotelWorkspace(storage = globalThis.localStorage) {
  const values = Object.fromEntries(HOTEL_RESET_KEYS.map(key => [key, storage.getItem(key)]));
  storage.setItem(HOTEL_BACKUP_KEY, JSON.stringify({ schemaVersion: 1, tenantId: 'hotel-vivek', savedAt: new Date().toISOString(), values }));
  const client = blankHotelWorkspace();
  try {
    for (const key of HOTEL_RESET_KEYS) if (key !== HOTEL_WORKSPACE_KEY) storage.removeItem(key);
    saveHotelWorkspace(client, storage);
  } catch (error) {
    try { restoreRaw(storage, values); } catch { /* The saved backup remains available if storage is blocked. */ }
    throw new Error('Hotel Vivek could not be reset. A local backup was retained; enable browser storage and retry.');
  }
  return client;
}

export function restoreHotelWorkspace(storage = globalThis.localStorage) {
  const backup = JSON.parse(storage.getItem(HOTEL_BACKUP_KEY) || 'null');
  if (backup?.schemaVersion !== 1 || backup.tenantId !== 'hotel-vivek' || !backup.values ||
    !HOTEL_RESET_KEYS.every(key => backup.values[key] === null || typeof backup.values[key] === 'string')) throw new Error('No valid Hotel Vivek reset backup is available.');
  let client;
  if (backup.values[HOTEL_WORKSPACE_KEY]) {
    client = JSON.parse(backup.values[HOTEL_WORKSPACE_KEY]).client;
  } else {
    client = blankHotelWorkspace();
    const legacy = JSON.parse(backup.values['peak-tenant-onboarding-v3'] || 'null');
    if (legacy) {
      client.setupData = { ...client.setupData, ...legacy, preview: true };
      client.entities = copy(legacy.entities);
      const admin = legacy.users?.find(user => user.role === 'Master admin' && user.status === 'Active');
      client.admin = admin?.name || ''; client.email = admin?.email || '';
      const time = JSON.parse(backup.values['peak-attendance-leave-v1:hotel-vivek'] || 'null');
      const importedIds = new Set(tenantEmployees(client, client.setupData, emptyWorkspace()).map(person => person.id));
      client.workspaceData.people = (time?.directory || []).filter(person => !importedIds.has(person.id));
      client.employees = tenantEmployees(client, client.setupData, client.workspaceData).length;
    }
  }
  if (!validClient(client)) throw new Error('The backup contains invalid setup data. The current blank workspace was not changed.');
  const current = Object.fromEntries(HOTEL_RESET_KEYS.map(key => [key, storage.getItem(key)]));
  try { restoreRaw(storage, backup.values); saveHotelWorkspace(client, storage); }
  catch { try { restoreRaw(storage, current); } catch {} throw new Error('Could not restore the backup. Enable browser storage and retry.'); }
  return client;
}

export function loadHotelWorkspace(storage) {
  try {
    storage ||= globalThis.localStorage;
    const raw = storage.getItem(HOTEL_WORKSPACE_KEY);
    if (!raw) return { client: resetHotelWorkspace(storage), error: '' };
    const saved = JSON.parse(raw);
    if (saved?.schemaVersion !== 1 || !validClient(saved.client)) throw new Error('Invalid workspace snapshot');
    return { client: saved.client, error: '' };
  } catch { return { client: null, error: 'Hotel Vivek local data could not be loaded. It has not been replaced. Enable browser storage or restore a valid saved copy, then retry.' }; }
}
