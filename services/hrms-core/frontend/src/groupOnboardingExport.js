// Six-step group wizard snapshot for local demos; not a provisioning API payload.
export function createGroupOnboardingExport(group, exportedAt = new Date().toISOString()) {
  const pick = keys => Object.fromEntries(keys.filter(key => group[key] !== undefined).map(key => [key, group[key]]));
  return JSON.parse(JSON.stringify({
    format: 'peak-hrms.group-onboarding-preview',
    schemaVersion: 1,
    exportedAt,
    mode: 'frontend-mock',
    backendConnected: false,
    groupId: group.id,
    steps: {
      groupProfile: pick(['name', 'code', 'industry', 'domain', 'city', 'country']),
      brandExperience: pick(['appName', 'logo', 'accent', 'navigation', 'density', 'welcome']),
      companyStructure: { entities: group.entities.map(({ id, name, code }) => ({ ...(id ? { id } : {}), name, code })) },
      modulesDefaults: pick(['modules', 'currency', 'timezone', 'fiscal', 'language']),
      primaryAdmin: { name: group.admin, email: group.email, role: group.role },
      reviewLaunch: { launchDate: group.launchDate, confirmed: group.confirmed, previewStatus: group.status },
    },
  }));
}

export function downloadGroupOnboardingExport(snapshot) {
  const code = String(snapshot.steps.groupProfile.code || 'group').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const filename = `${code}-group-onboarding-mock-${snapshot.exportedAt.slice(0, 10)}.json`;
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
