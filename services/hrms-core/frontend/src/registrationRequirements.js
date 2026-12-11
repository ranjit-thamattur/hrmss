// Current frontend preview readiness rules, not a determination of statutory applicability.
export const REQUIRED_REGISTRATIONS = ['PF (EPFO)', 'ESI', 'GST', 'Professional tax'];

export function missingRequiredRegistrations(setup) {
  return setup.entities.flatMap(entity => {
    const missing = REQUIRED_REGISTRATIONS.filter(type => !setup.registrations.some(record => record.entity === entity.id && record.type === type));
    return missing.length ? [{ entity: entity.id, company: entity.short || entity.name || entity.code, types: missing }] : [];
  });
}

export function registrationsReady(setup) {
  return setup.entities.length > 0 && missingRequiredRegistrations(setup).length === 0;
}
