// Local preview metadata only: never part of the company-setup API payload.
const DAY = 86400000;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function expiryDay(value) {
  const text = String(value || '').trim();
  let year, month, day;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const legacy = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(text);
  if (iso) [, year, month, day] = iso.map(Number);
  else if (legacy) {
    year = Number(legacy[3]); month = MONTHS.indexOf(legacy[2].slice(0, 3).toLowerCase()) + 1; day = Number(legacy[1]);
    if (![...MONTHS, ...FULL_MONTHS].includes(legacy[2].toLowerCase())) return null;
  } else return null;
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, day: date.getTime() / DAY };
}

export function renewalToday(timeZone = 'Asia/Kolkata', now = new Date()) {
  let format;
  try { format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  catch { format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }); }
  const parts = Object.fromEntries(format.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function registrationKey(record) {
  return JSON.stringify([String(record.entity), String(record.id)]);
}

export function registrationRenewals(registrations, entity, today) {
  const reference = expiryDay(today);
  if (!reference) return [];
  return registrations.filter(record => record.entity === entity && record.status !== 'Exempt').flatMap(record => {
    const expiry = expiryDay(record.expires);
    if (!expiry || record.id === undefined || record.id === null) return [];
    const days = expiry.day - reference.day;
    if (days > 60) return [];
    return [{ ...record, expiryDate: expiry.iso, days, urgency: days < 0 ? 'expired' : days === 0 ? 'today' : days <= 30 ? 'within30' : 'within60' }];
  }).sort((a, b) => a.days - b.days || registrationKey(a).localeCompare(registrationKey(b)));
}

export function renewalOwnersKey(tenantId) {
  if (typeof tenantId !== 'string' || !tenantId.trim()) throw new Error('A tenant ID is required to save renewal owners.');
  return `peak-registration-renewals-v1:${encodeURIComponent(tenantId)}`;
}

export function loadRenewalOwners(tenantId, storage) {
  try {
    const text = (storage || globalThis.localStorage).getItem(renewalOwnersKey(tenantId));
    if (!text) return { assignments: {}, error: '' };
    const saved = JSON.parse(text);
    if (saved?.schemaVersion !== 1 || saved.tenantId !== tenantId || !saved.assignments || typeof saved.assignments !== 'object' || Array.isArray(saved.assignments)) throw new Error('Invalid renewal owners');
    for (const [key, owner] of Object.entries(saved.assignments)) {
      const pair = JSON.parse(key);
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(value => typeof value === 'string') || !owner ||
          !['userId', 'name', 'email', 'assignedAt'].every(field => typeof owner[field] === 'string') || !owner.name.trim()) throw new Error('Invalid renewal owner');
    }
    return { assignments: saved.assignments, error: '' };
  } catch { return { assignments: {}, error: 'Renewal owners could not be loaded from this browser. Enable browser storage or restore its saved data, then retry.' }; }
}

export function saveRenewalOwner(tenantId, registration, owner, storage) {
  const loaded = loadRenewalOwners(tenantId, storage);
  if (loaded.error) throw new Error(loaded.error);
  const assignments = { ...loaded.assignments };
  const key = registrationKey(registration);
  if (owner) assignments[key] = owner;
  else delete assignments[key];
  try { (storage || globalThis.localStorage).setItem(renewalOwnersKey(tenantId), JSON.stringify({ schemaVersion: 1, tenantId, assignments })); }
  catch { throw new Error('Could not save the renewal owner. Browser storage may be full or blocked. Retry after enabling storage.'); }
  return assignments;
}
