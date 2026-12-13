// PEAKHRMS-230/221: the server's saved setup (GET /api/setup/wizard) -> the wizard's own data, so the screens show the database.
// Things the server does not keep (users: Cognito; employee rows: their own import) stay as they are in the screen.
export function fromServer(doc, current) {
  const cs = doc?.companySetup || {};
  const list = key => (Array.isArray(cs[key]) ? cs[key] : []);
  return {
    ...current,
    entities: list('entities').map(e => ({ ...e, id: e.code, signatories: e.signatories || [] })),
    outlets: list('outlets'), registrations: list('registrations'), banks: list('banks'), departments: list('departments'),
    designations: list('designations'), grades: list('grades'), employmentTypes: list('employmentTypes'),
    numbering: { keepImported: true, ...(current?.numbering || {}), ...(cs.numbering || {}), series: cs.numbering?.series || [] },
    holidays: list('holidays'), holidayCoverage: Boolean(cs.holidayCoverage), shifts: list('shifts'), weeklyOffs: list('weeklyOffs'),
    live: Boolean(cs.live), goLiveDate: cs.goLiveDate || current?.goLiveDate,
  };
}
