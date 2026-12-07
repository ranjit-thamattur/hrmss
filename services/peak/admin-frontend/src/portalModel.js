export const PORTAL_STORAGE_KEY = 'peak-admin-portal-preview-v1';
export const DEPLOYMENT_STATES = ['Not provisioned', 'Provisioning', 'Ready', 'Failed'];

export const sampleTenants = [
  { id: 'hotel-vivek', name: 'Hotel Vivek Group', code: 'HV', industry: 'Hospitality', domain: 'hotelvivek', city: 'Ooty', country: 'India', admin: 'Hotel Vivek Admin', email: 'admin@hotelvivek.example', appName: 'Peak', accent: '#47745d', logo: '', modules: ['People', 'Attendance', 'Payroll', 'Reports'], entities: [{ name: 'Hotel Vivek', code: 'HVPL' }], deploymentStatus: 'Ready', configurationReady: true, usersCount: 8, pendingInvitations: 1, invitationStatus: 'Accepted', updatedAt: '2026-12-07T04:30:00Z' },
  { id: 'meridian', name: 'Meridian Healthcare', code: 'MRD', industry: 'Healthcare', domain: 'meridian', city: 'Pune', country: 'India', admin: 'Meridian Admin', email: 'admin@meridian.example', appName: 'Meridian People', accent: '#386d88', logo: '', modules: ['People', 'Attendance', 'Reports'], entities: [], deploymentStatus: 'Ready', configurationReady: true, usersCount: 12, pendingInvitations: 1, invitationStatus: 'Not invited', updatedAt: '2026-12-07T03:45:00Z' },
  { id: 'atlas', name: 'Atlas Retail Collective', code: 'ARC', industry: 'Retail', domain: 'atlas-retail', city: 'Bengaluru', country: 'India', admin: 'Atlas Admin', email: 'admin@atlas.example', appName: 'Atlas People', accent: '#a06a40', logo: '', modules: ['People', 'Attendance', 'Reports'], entities: [], deploymentStatus: 'Not provisioned', configurationReady: false, usersCount: 0, pendingInvitations: 0, invitationStatus: 'Not invited', updatedAt: '2026-12-06T11:00:00Z' },
  { id: 'northstar', name: 'Northstar Hospitality', code: 'NSH', industry: 'Hospitality', domain: 'northstar', city: 'Kochi', country: 'India', admin: 'Northstar Admin', email: 'admin@northstar.example', appName: 'Northstar People', accent: '#756089', logo: '', modules: ['People', 'Attendance'], entities: [], deploymentStatus: 'Provisioning', configurationReady: true, usersCount: 0, pendingInvitations: 0, invitationStatus: 'Not invited', updatedAt: '2026-12-07T05:00:00Z' },
];

export function canInvite(tenant) {
  return tenant?.deploymentStatus === 'Ready';
}
export function validateRecipient(recipient) {
  if (typeof recipient.name !== 'string' || recipient.name.trim().length < 2) return 'Enter the administrator’s full name.';
  if (typeof recipient.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email.trim())) return 'Enter a valid work email.';
  return '';
}
export function prepareInvitation(tenant, recipient, id = crypto.randomUUID(), now = new Date().toISOString()) {
  if (!canInvite(tenant)) throw new Error('The deployment must be ready before its first administrator can be invited.');
  const problem = validateRecipient(recipient);
  if (problem) throw new Error(problem);
  return { id, tenantId: tenant.id, tenantCode: tenant.code, name: recipient.name.trim(), email: recipient.email.trim(), preparedAt: now, status: 'Preview prepared', delivery: 'not-sent', mode: 'frontend-preview' };
}
export function invitationUrl(id, href = location.href) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(id)) throw new Error('Invalid preview link.');
  const url = new URL(href); url.search = ''; url.hash = `invite-preview=${id}`; return url.href;
}
export function invitationIdFromHash(hash) {
  if (!hash.startsWith('#invite-preview=')) return null;
  const value = hash.slice('#invite-preview='.length);
  return /^[a-zA-Z0-9_-]{8,100}$/.test(value) ? value : '';
}
const groupKeys = ['id', 'name', 'code', 'industry', 'domain', 'city', 'country', 'currency', 'timezone', 'fiscal', 'appName', 'logo', 'accent', 'navigation', 'density', 'welcome', 'admin', 'email', 'role', 'language', 'launchDate'];
export function configurationSnapshot(tenant, exportedAt = new Date().toISOString()) {
  return {
    format: 'peak-hrms.group-onboarding-preview', schemaVersion: 1, exportedAt, mode: 'frontend-mock', backendConnected: false,
    groupId: tenant.id, steps: {
      groupProfile: Object.fromEntries(['name', 'code', 'industry', 'domain', 'city', 'country'].map(key => [key, tenant[key] || ''])),
      brandExperience: Object.fromEntries(['appName', 'logo', 'accent', 'navigation', 'density', 'welcome'].map(key => [key, tenant[key] || ''])),
      companyStructure: { entities: (tenant.entities || []).map(({ name, code }) => ({ name, code })) },
      modulesDefaults: { modules: tenant.modules || [], currency: tenant.currency || 'INR', timezone: tenant.timezone || 'Asia/Kolkata', fiscal: tenant.fiscal || 'April', language: tenant.language || 'English' },
      primaryAdmin: { name: tenant.admin, email: tenant.email, role: tenant.role || 'Group administrator' },
      reviewLaunch: { launchDate: tenant.launchDate || '', confirmed: !!tenant.configurationReady, previewStatus: 'Draft' },
    },
  };
}
function publicTenant(tenant) {
  const fields = [...groupKeys, 'deploymentStatus', 'configurationReady', 'usersCount', 'pendingInvitations', 'invitationStatus', 'updatedAt'];
  return { ...Object.fromEntries(fields.filter(key => tenant[key] !== undefined).map(key => [key, tenant[key]])), modules: [...(tenant.modules || [])], entities: (tenant.entities || []).map(({ name, code }) => ({ name, code })) };
}
function validTenant(item) {
  return item && ['id', 'name', 'code', 'domain', 'admin', 'email', 'appName', 'accent'].every(key => typeof item[key] === 'string') &&
    !!item.id && typeof item.configurationReady === 'boolean' && DEPLOYMENT_STATES.includes(item.deploymentStatus) && Number.isInteger(item.usersCount) && item.usersCount >= 0 &&
    Number.isInteger(item.pendingInvitations) && item.pendingInvitations >= 0 && Array.isArray(item.modules) && item.modules.every(value => typeof value === 'string') &&
    Array.isArray(item.entities) && item.entities.every(value => typeof value.name === 'string' && typeof value.code === 'string');
}
function validInvitation(item, tenants) {
  return item && typeof item.id === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(item.id) && tenants.some(tenant => tenant.id === item.tenantId) &&
    !validateRecipient(item) && item.mode === 'frontend-preview' && item.delivery === 'not-sent' && item.status === 'Preview prepared' && Number.isFinite(Date.parse(item.preparedAt));
}
export function loadPortal(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(PORTAL_STORAGE_KEY);
    if (!raw) return { tenants: structuredClone(sampleTenants), invitations: [], error: '' };
    const saved = JSON.parse(raw);
    if (saved.schemaVersion !== 1 || !Array.isArray(saved.tenants) || !saved.tenants.every(validTenant) || new Set(saved.tenants.map(item => item.id)).size !== saved.tenants.length ||
      !Array.isArray(saved.invitations) || !saved.invitations.every(item => validInvitation(item, saved.tenants)) || new Set(saved.invitations.map(item => item.id)).size !== saved.invitations.length) throw new Error('Invalid preview data');
    return { tenants: saved.tenants.map(publicTenant), invitations: saved.invitations, error: '' };
  } catch { return { tenants: structuredClone(sampleTenants), invitations: [], error: 'Saved portal previews could not be loaded. Sample tenants are shown; the stored data has not been deleted.' }; }
}
export function savePortal(tenants, invitations, storage = globalThis.localStorage) {
  if (!tenants.every(validTenant) || new Set(tenants.map(item => item.id)).size !== tenants.length || !invitations.every(item => validInvitation(item, tenants)) || new Set(invitations.map(item => item.id)).size !== invitations.length) throw new Error('The portal preview data is invalid.');
  const safeInvitations = invitations.map(({ id, tenantId, tenantCode, name, email, preparedAt, status, delivery, mode }) => ({ id, tenantId, tenantCode, name, email, preparedAt, status, delivery, mode }));
  storage.setItem(PORTAL_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, tenants: tenants.map(publicTenant), invitations: safeInvitations }));
}
export function saveConfiguration(tenants, draft, ready, now = new Date().toISOString()) {
  const previous = tenants.find(item => item.id === draft.id);
  if (tenants.some(item => item.id !== draft.id && ((draft.code && item.code === draft.code) || (draft.domain && item.domain === draft.domain)))) throw new Error('This group code or workspace address already belongs to another tenant.');
  const next = publicTenant({ ...draft, id: previous?.id || draft.id || crypto.randomUUID(), deploymentStatus: previous?.deploymentStatus || 'Not provisioned', configurationReady: !!ready,
    usersCount: previous?.usersCount || 0, pendingInvitations: previous?.pendingInvitations || 0, invitationStatus: previous?.invitationStatus || 'Not invited', updatedAt: now });
  if (!validTenant(next)) throw new Error('Enter a valid group configuration before saving.');
  return [next, ...tenants.filter(item => item.id !== next.id)];
}
