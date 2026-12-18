// PEAKHRMS-230/221: the server's saved setup (GET /api/setup/wizard) -> the wizard's own data, so the screens show the database.
// Things the server does not keep (users: Cognito; employee rows: their own import) stay as they are in the screen.
export function fromServer(doc, current) {
  const cs = doc?.companySetup || {};
  const list = key => (Array.isArray(cs[key]) ? cs[key] : []);
  // Server references use company/outlet codes. Keep this browser's matching IDs so
  // local leave coverage, employee links and user scopes survive Load saved setup.
  // Values still come from the server; only the frontend reference identity is kept.
  const entities = list('entities').map(e => ({ ...e,
    id: current?.entities?.find(item => item.code === e.code)?.id ?? e.code,
    signatories: e.signatories || [],
  }));
  const companyId = ref => entities.find(e => e.code === ref)?.id ?? ref;
  const outlets = list('outlets').map(o => ({ ...o,
    entity: companyId(o.entity),
    id: current?.outlets?.find(item => item.code === o.code && item.entity === companyId(o.entity))?.id ?? o.id ?? o.code,
  }));
  const outletId = (ref, entity) => outlets.find(o => o.entity === entity && o.code === ref)?.id ?? ref;
  const forCompany = rows => rows.map(row => ({ ...row, entity: companyId(row.entity) }));
  return {
    ...current,
    entities: entities.map(e => ({ ...e, parentEntityId: companyId(e.parentEntityId || '') })),
    outlets: outlets.map(o => ({ ...o, parentOutletId: outletId(o.parentOutletId || '', o.entity) })),
    registrations: forCompany(list('registrations')), banks: forCompany(list('banks')), departments: list('departments'),
    designations: list('designations'), grades: list('grades'), employmentTypes: list('employmentTypes'),
    numbering: { keepImported: true, ...(current?.numbering || {}), ...(cs.numbering || {}), series: forCompany(cs.numbering?.series || []) },
    holidays: list('holidays'), holidayCoverage: Boolean(cs.holidayCoverage), shifts: list('shifts'), weeklyOffs: list('weeklyOffs'),
    live: Boolean(cs.live), goLiveDate: cs.goLiveDate || current?.goLiveDate,
  };
}
