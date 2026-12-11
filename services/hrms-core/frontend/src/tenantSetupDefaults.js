export function createTenantSetup(group) {
  const entities = group.entities.map((entity, index) => ({ ...entity, id: entity.id || `${group.id}-entity-${index}`, short: entity.short || entity.name, state: '', pan: '', address: '', status: 'Active', signatories: [] }));
  return {
    groupName: group.name, groupCode: group.code, preview: true,
    entities, outlets: [], registrations: [], banks: [], departments: [], designations: [], grades: [], employmentTypes: [],
    numbering: { mode: 'entity', keepImported: true, series: entities.map(entity => ({ entity: entity.id, prefix: entity.code + '-', digits: 5, next: 1 })) },
    holidays: [], holidayCoverage: false, shifts: [], weeklyOffs: [],
    users: group.admin && group.email ? [{ id: 'primary-admin', name: group.admin, email: group.email, role: 'Master admin', scope: 'Whole group', status: 'Active', linked: 'Not linked yet' }] : [],
    employeeImport: { file: '', checked: false, total: 0, ready: 0, errors: 0, imported: 0, importedRecords: [] },
    live: false, goLiveDate: group.launchDate || new Date().toISOString().slice(0, 10),
  };
}
