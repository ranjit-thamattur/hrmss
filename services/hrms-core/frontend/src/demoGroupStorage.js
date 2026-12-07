import { createGroupOnboardingExport } from './groupOnboardingExport.js';

export const DEMO_GROUPS_KEY = 'peak-demo-groups-v1';

function restoreGroup(snapshot) {
  if (snapshot?.format !== 'peak-hrms.group-onboarding-preview' || snapshot.schemaVersion !== 1 ||
      typeof snapshot.groupId !== 'string' || !snapshot.groupId || snapshot.groupId === 'hotel') throw new Error('Invalid group');
  const steps = snapshot.steps;
  const sections = ['groupProfile', 'brandExperience', 'companyStructure', 'modulesDefaults', 'primaryAdmin', 'reviewLaunch'];
  if (!sections.every(key => steps?.[key] && typeof steps[key] === 'object' && !Array.isArray(steps[key]))) throw new Error('Missing steps');
  const { groupProfile, brandExperience, companyStructure, modulesDefaults, primaryAdmin, reviewLaunch } = steps;
  for (const [section, fields] of [
    [groupProfile, ['name', 'code', 'industry', 'domain', 'city', 'country']],
    [brandExperience, ['appName', 'logo', 'accent', 'navigation', 'density', 'welcome']],
    [modulesDefaults, ['currency', 'timezone', 'fiscal', 'language']],
    [primaryAdmin, ['name', 'email', 'role']],
    [reviewLaunch, ['launchDate']],
  ]) {
    if (fields.some(key => section[key] !== undefined && typeof section[key] !== 'string')) throw new Error('Invalid field');
  }
  if (typeof groupProfile.name !== 'string' || typeof groupProfile.code !== 'string' ||
      !Array.isArray(companyStructure.entities) || !companyStructure.entities.every(entity => entity && typeof entity.name === 'string' && typeof entity.code === 'string' && (entity.id === undefined || typeof entity.id === 'string')) ||
      !Array.isArray(modulesDefaults.modules) || !modulesDefaults.modules.every(item => typeof item === 'string') ||
      !['Draft', 'Live'].includes(reviewLaunch.previewStatus) ||
      (reviewLaunch.confirmed !== undefined && typeof reviewLaunch.confirmed !== 'boolean')) throw new Error('Invalid values');
  // Only restore the six-step wizard's fields, never arbitrary stored properties.
  const pick = (object, keys) => Object.fromEntries(keys.filter(key => object[key] !== undefined).map(key => [key, object[key]]));
  return {
    id: snapshot.groupId,
    ...pick(groupProfile, ['name', 'code', 'industry', 'domain', 'city', 'country']),
    ...pick(brandExperience, ['appName', 'logo', 'accent', 'navigation', 'density', 'welcome']),
    ...pick(modulesDefaults, ['modules', 'currency', 'timezone', 'fiscal', 'language']),
    entities: companyStructure.entities.map(({ id, name, code }) => ({ ...(id ? { id } : {}), name, code })),
    admin: primaryAdmin.name || '', email: primaryAdmin.email || '', role: primaryAdmin.role || 'Group administrator',
    launchDate: reviewLaunch.launchDate || '', confirmed: reviewLaunch.confirmed === true,
    status: reviewLaunch.previewStatus, employees: 0,
  };
}

export function loadDemoGroups(fallback, storage) {
  try {
    const text = (storage || globalThis.localStorage).getItem(DEMO_GROUPS_KEY);
    if (!text) return { clients: fallback, error: '' };
    const saved = JSON.parse(text);
    if (saved?.format !== 'peak-hrms.demo-groups' || saved.schemaVersion !== 1 || !Array.isArray(saved.groups)) throw new Error('Invalid storage');
    const restored = saved.groups.map(restoreGroup);
    if (new Set(restored.map(group => group.id)).size !== restored.length) throw new Error('Duplicate groups');
    return { clients: [...restored, ...fallback.filter(group => !restored.some(item => item.id === group.id))], error: '' };
  } catch {
    return { clients: fallback, error: 'Saved demo groups could not be loaded. Browser storage may be unavailable or the saved data is invalid. The sample workspaces are still available.' };
  }
}

export function saveDemoGroups(clients, storage) {
  try {
    const groups = clients.filter(client => client.id !== 'hotel').map(client => createGroupOnboardingExport(client));
    (storage || globalThis.localStorage).setItem(DEMO_GROUPS_KEY, JSON.stringify({ format: 'peak-hrms.demo-groups', schemaVersion: 1, groups }));
    return '';
  } catch {
    return 'Could not save the group in this browser. Storage may be full or blocked. Try a smaller logo or enable browser storage, then retry. Your current form is still open.';
  }
}
