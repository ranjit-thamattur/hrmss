import { canManagePeople } from '../../tenantAccess.js';
export const FORMAT = 'peak-hrms.attendance-leave-preview';
export const SCHEMA_VERSION = 1;
export const BIOMETRIC_CODES = {
  A: { status: 'Non-working day' },
  L: { status: 'Employment ended' },
  H: { status: 'Half day' },
  N: { status: 'Not yet employed' },
  J: { status: 'Present', review: 'Worked before biometric registration' },
  X: { status: 'Present', review: 'Missing biometric record' },
};
export const ATTENDANCE_STATUSES = [...new Set(['Present', 'Absent', 'On leave', 'Weekly off', 'Holiday', ...Object.values(BIOMETRIC_CODES).map(mark => mark.status)])];
const worked = status => status === 'Present' || status === 'Half day';
export const REQUEST_STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn'];
export const APPROVER_ROLES = ['head', 'hr', 'gm'];
const clone = value => JSON.parse(JSON.stringify(value));
export const id = () => crypto.randomUUID();

export function dayKey(timezone = 'Asia/Kolkata', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
}
const dateObject = value => new Date(value + 'T12:00:00Z');
export function shiftDate(value, count) {
  const date = dateObject(value); date.setUTCDate(date.getUTCDate() + count); return date.toISOString().slice(0, 10);
}
export function datesBetween(from, to) {
  if (!validDate(from) || !validDate(to) || to < from) return [];
  const count = Math.round((dateObject(to) - dateObject(from)) / 86400000) + 1;
  if (count > 366) return [];
  return Array.from({ length: count }, (_, index) => shiftDate(from, index));
}
export function emptyState(tenantId) {
  return { format: FORMAT, schemaVersion: SCHEMA_VERSION, tenantId, revision: 0, updatedAt: null, directory: [], attendance: [], imports: [], policies: [], policyAssignments: [], requests: [], adjustments: [], history: [] };
}
export function storageKey(tenantId) { return 'peak-attendance-leave-v1:' + encodeURIComponent(tenantId); }
export function validateState(value, tenantId) {
  return value?.format === FORMAT && value.schemaVersion === SCHEMA_VERSION && value.tenantId === tenantId &&
    Number.isInteger(value.revision) && ['attendance', 'imports', 'policies', 'requests', 'adjustments', 'history'].every(key => Array.isArray(value[key])) &&
    (value.policyAssignments === undefined || Array.isArray(value.policyAssignments) && value.policyAssignments.every(row => row && typeof row.employee === 'string' && typeof row.policyId === 'string')) &&
    value.attendance.every(row => row && typeof row.id === 'string' && validDate(row.date) && typeof row.employee === 'string' && ATTENDANCE_STATUSES.includes(row.status)) &&
    value.requests.every(row => row && typeof row.id === 'string' && validDate(row.from) && validDate(row.to) && REQUEST_STATUSES.includes(row.status)) &&
    (value.directory === undefined || Array.isArray(value.directory) && value.directory.every(person => person && typeof person.id === 'string' && typeof person.code === 'string' && typeof person.name === 'string')) &&
    value.policies.every(row => row && (row.designations === undefined || Array.isArray(row.designations)) &&
      (row.approvalStatus === undefined || ['Draft', 'Approved'].includes(row.approvalStatus)) && typeof row.id === 'string' && typeof row.policyId === 'string' && validDate(row.effectiveFrom) && Array.isArray(row.types) &&
      Array.isArray(row.companies) && Array.isArray(row.outlets) && Array.isArray(row.departments) && Array.isArray(row.employmentTypes) &&
      Array.isArray(row.approvalRoles) && row.types.every(type => type && typeof type.code === 'string' && (!type.sharedQuotaWith || row.types.some(t => t?.paid && t.code === type.sharedQuotaWith && !t.sharedQuotaWith)))) &&
    value.requests.every(row => row.policySnapshot && Array.isArray(row.policySnapshot.approvalRoles) && Array.isArray(row.decisions) && Array.isArray(row.chargeableDates) && Number.isFinite(row.days));
}
export function readState(tenantId, storage) {
  try {
    const raw = storage.getItem(storageKey(tenantId));
    if (!raw) return { state: emptyState(tenantId), error: '', writable: true };
    const parsed = JSON.parse(raw);
    if (!validateState(parsed, tenantId)) throw new Error('Invalid or incompatible saved records.');
    return { state: parsed, error: '', writable: true };
  } catch {
    return { state: emptyState(tenantId), error: 'Saved attendance and leave data could not be read. It has not been overwritten. Ask a developer to restore a valid saved copy before continuing.', writable: false };
  }
}
export function saveState(next, expectedRevision, storage) {
  const current = readState(next.tenantId, storage);
  if (!current.writable) throw new Error(current.error);
  if (current.state.revision !== expectedRevision) throw new Error('Another tab updated this workspace. Reload before saving so its changes are preserved.');
  if (!validateState(next, next.tenantId)) throw new Error('The attendance and leave data is invalid.');
  try { storage.setItem(storageKey(next.tenantId), JSON.stringify(next)); }
  catch { throw new Error('Browser storage is unavailable or full. Nothing was saved. Remove large browser data or allow storage, then retry.'); }
}
export function revision(state, actor, action, changes, target = '') {
  return { ...state, ...changes, revision: state.revision + 1, updatedAt: new Date().toISOString(),
    history: [{ id: id(), action, target, actor: actor.name, role: actor.role, at: new Date().toISOString() }, ...state.history] };
}
export function exportEnvelope(state, operation, payload, context = {}) {
  return { format: FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), mode: 'frontend-mock',
    backendConnected: false, tenantId: state.tenantId, revision: state.revision, operation, context, payload: clone(payload) };
}
export function canSeePerson(actor, employee) {
  if (!employee) return false;
  if (actor.role === 'employee') return employee.id === actor.employeeId;
  if (actor.role === 'head') return !!actor.department && employee.department === actor.department;
  return canManagePeople(actor.role) || actor.role === 'gm';
}
export function policyDraft(today) {
  return { name: '', code: '', description: '', effectiveFrom: today, status: 'Active', reason: '',
    companies: [], outlets: [], departments: [], designations: [], employmentTypes: [], minServiceDays: 0, probationEligible: true,
    yearStartMonth: 4, weeklyOffDays: [0], countHolidays: false, countWeeklyOffs: false, sandwich: false,
    approvalRoles: ['hr'], types: [leaveTypeDraft()] };
}
export function leaveTypeDraft() {
  return { code: 'CL', name: 'Casual leave', paid: true, annualDays: 12, allocation: 'upfront', creditTiming: 'month-start',
    prorate: false, halfDay: true, minDays: 0.5, maxDays: 30, noticeDays: 0, requireReason: true, reasonAboveDays: 0, sharedQuotaWith: '', documentAfterDays: 0,
    allowNegative: false, negativeLimit: 0, carryForward: false, carryCap: 0, carryExpiryMonths: 3 };
}
export function policyIssues(draft, policies = []) {
  const issues = [];
  if (!draft.name?.trim()) issues.push('Enter a policy name.');
  if (!/^[A-Z][A-Z0-9_-]{1,15}$/.test(draft.code || '')) issues.push('Use a 2–16 character policy code starting with a letter.');
  if (!validDate(draft.effectiveFrom)) issues.push('Choose a valid effective date.');
  if (!['Active', 'Inactive'].includes(draft.status)) issues.push('Choose an active or inactive status.');
  if (policies.some(p => p.code === draft.code && p.policyId !== draft.policyId)) issues.push('This policy code is already used.');
  const old = policies.filter(p => p.policyId === draft.policyId && p.approvalStatus !== 'Draft').sort((a, b) => b.version - a.version)[0];
  if (old && !draft.reason?.trim()) issues.push('Explain the reason for revising the policy.');
  if (old && draft.effectiveFrom <= old.effectiveFrom) issues.push('A revision must take effect after the previous version. Existing versions are retained.');
  if (!Number.isInteger(Number(draft.minServiceDays)) || Number(draft.minServiceDays) < 0 || Number(draft.minServiceDays) > 3650) issues.push('Minimum service must be 0–3650 days.');
  if (!Number.isInteger(Number(draft.yearStartMonth)) || Number(draft.yearStartMonth) < 1 || Number(draft.yearStartMonth) > 12) issues.push('Choose a valid leave-year start month.');
  if (!draft.approvalRoles?.length || draft.approvalRoles.length > 2 || draft.approvalRoles.some(role => !APPROVER_ROLES.includes(role)) || new Set(draft.approvalRoles).size !== draft.approvalRoles.length) issues.push('Select distinct approval roles.');
  if (!draft.weeklyOffDays?.every(day => Number.isInteger(day) && day >= 0 && day <= 6)) issues.push('Choose valid weekly off days.');
  if (!draft.types?.length) issues.push('Add at least one leave type.');
  const codes = new Set();
  for (const type of draft.types || []) {
    const label = type.name?.trim() || 'Leave type';
    if (!type.name?.trim() || !/^[A-Z][A-Z0-9_-]{0,11}$/.test(type.code || '') || codes.has(type.code)) issues.push('Each leave type needs a name and a unique 1–12 character code.');
    codes.add(type.code);
    if (type.sharedQuotaWith) {
      const owner = draft.types.find(item => item.code === type.sharedQuotaWith);
      if (!type.paid || !owner?.paid || owner === type || owner.sharedQuotaWith) issues.push(label + ': select a paid leave type with its own quota.');
    }
    const threshold = Number(type.reasonAboveDays ?? 0);
    if (type.requireReason && (!Number.isFinite(threshold) || threshold < 0 || threshold > 366 || threshold % 0.5)) issues.push(label + ': enter a reason threshold from 0 to 366 in half-day increments.');
    for (const key of ['annualDays', 'minDays', 'maxDays', 'noticeDays', 'documentAfterDays', 'negativeLimit', 'carryCap', 'carryExpiryMonths']) {
      if (!Number.isFinite(Number(type[key])) || Number(type[key]) < 0) issues.push(label + ': ' + key + ' must be a non-negative number.');
    }
    if (Number(type.annualDays) > 366 || Number(type.maxDays) > 366 || Number(type.minDays) < 0.5 || Number(type.maxDays) < Number(type.minDays)) issues.push(label + ': use a minimum of at least 0.5 days and a maximum up to 366 days.');
    if (!Number.isInteger(Number(type.noticeDays))) issues.push(label + ': advance notice must use whole days.');
    if (Number(type.minDays) % 0.5 || Number(type.maxDays) % 0.5 || Number(type.annualDays) % 0.5) issues.push(label + ': day amounts must use half-day increments.');
    if (!['upfront', 'monthly'].includes(type.allocation)) issues.push(label + ': choose upfront or monthly allocation.');
    if (!['month-start', 'month-end'].includes(type.creditTiming)) issues.push(label + ': choose a credit timing.');
    if (type.carryForward && (Number(type.carryCap) > 366 || Number(type.carryExpiryMonths) < 1 || Number(type.carryExpiryMonths) > 12)) issues.push(label + ': set carry expiry to 1–12 months and a cap up to 366 days.');
  }
  return [...new Set(issues)];
}
export function savePolicy(state, draft, actor) {
  if (actor.role !== 'hr') throw new Error('Only the HR Manager can create or edit a policy draft.');
  const issues = policyIssues(draft, state.policies);
  if (issues.length) throw new Error(issues[0]);
  const previous = state.policies.filter(p => p.policyId === draft.policyId);
  const editing = previous.find(p => p.approvalStatus === 'Draft');
  if (editing && editing.id !== draft.id) throw new Error('Open the existing draft to edit it.');
  if (!editing && draft.approvalStatus === 'Draft') throw new Error('This draft has already been approved. Reopen the policy.');
  const policy = { ...clone(draft), id: editing?.id || id(), policyId: draft.policyId || id(), version: editing?.version ?? previous.length + 1,
    approvalStatus: 'Draft', approvedBy: null, approvedAt: null, createdBy: editing?.createdBy || actor.name,
    createdAt: editing?.createdAt || new Date().toISOString(), editedBy: actor.name, editorRole: actor.role };
  for (const key of ['minServiceDays', 'yearStartMonth']) policy[key] = Number(policy[key]);
  policy.types = policy.types.map(type => ({ ...type, ...Object.fromEntries(['annualDays', 'minDays', 'maxDays', 'noticeDays', 'documentAfterDays', 'negativeLimit', 'carryCap', 'carryExpiryMonths'].map(key => [key, Number(type[key])])) }));
  for (const type of policy.types.filter(t => t.sharedQuotaWith)) {
    const owner = quotaOwner(policy, type);
    for (const key of ['annualDays', 'allocation', 'creditTiming', 'prorate', 'carryForward', 'carryCap', 'carryExpiryMonths', 'allowNegative', 'negativeLimit']) {
      type[key] = owner[key];
    }
  }
  const policies = editing ? state.policies.map(p => p.id === editing.id ? policy : p) : [...state.policies, policy];
  return { state: revision(state, actor, 'Leave policy draft saved', { policies }, policy.id), policy };
}
export function approvePolicy(state, draftId, actor) {
  const draft = state.policies.find(p => p.id === draftId);
  if (actor.role !== 'master') throw new Error('Policy approval requires the Master admin.');
  if (draft?.approvalStatus !== 'Draft') throw new Error('Choose a saved draft for approval.');
  if (draft.editorRole !== 'hr') throw new Error('Ask the HR Manager to review and save this draft before approval.');
  const policy = { ...draft, approvalStatus: 'Approved', approvedBy: actor.name, approvedAt: new Date().toISOString() };
  return { state: revision(state, actor, 'Leave policy approved', { policies: state.policies.map(p => p.id === draftId ? policy : p) }, draftId), policy };
}
export function quotaOwner(policy, type) {
  return type.sharedQuotaWith ? policy.types.find(t => t.code === type.sharedQuotaWith) : type;
}
function quotaCodes(policy, type) {
  const owner = quotaOwner(policy, type);
  return new Set(policy.types.filter(t => (t.sharedQuotaWith || t.code) === owner.code).map(t => t.code));
}
export function applicable(policy, employee) {
  return !!employee && (!policy.companies.length || policy.companies.includes(employee.entity)) &&
    (!policy.outlets.length || policy.outlets.includes(employee.outlet)) &&
    (!policy.departments.length || policy.departments.includes(employee.department)) &&
    (!policy.designations?.length || policy.designations.includes(employee.designation)) &&
    (!policy.employmentTypes.length || policy.employmentTypes.includes(employee.employmentType || 'Unspecified')) &&
    (policy.probationEligible || employee.employmentType !== 'Probation');
}
export function policiesAt(policies, date) {
  const latest = new Map();
  for (const policy of policies.filter(p => p.approvalStatus !== 'Draft' && p.effectiveFrom <= date)) {
    const old = latest.get(policy.policyId);
    if (!old || policy.effectiveFrom > old.effectiveFrom || policy.version > old.version) latest.set(policy.policyId, policy);
  }
  return [...latest.values()].filter(p => p.status === 'Active');
}
export function employeePolicyAssignment(state, employee, date) {
  if (!employee || !validDate(date)) return { matches: [], policy: undefined };
  const matches = policiesAt(state.policies, date).filter(policy => {
    if (!applicable(policy, employee)) return false;
    if (!validDate(employee.joined)) return !Number(policy.minServiceDays);
    return date >= shiftDate(employee.joined, Number(policy.minServiceDays || 0));
  });
  const assignment = state.policyAssignments?.find(row => row.employee === employee?.id);
  const policy = matches.length === 1 ? matches[0] : matches.find(item => item.policyId === assignment?.policyId);
  return { matches, policy };
}

export function assignEmployeePolicy(state, employee, date, policyId, actor) {
  if (!canManagePeople(actor.role)) throw new Error('Only HR or Master admin can assign a leave policy.');
  const { matches } = employeePolicyAssignment(state, employee, date);
  if (matches.length < 2 || !matches.some(p => p.policyId === policyId)) throw new Error('Choose a policy that currently overlaps for this employee.');
  const assignment = { employee: employee.id, policyId, assignedBy: actor.name, assignedAt: new Date().toISOString() };
  const policyAssignments = [...(state.policyAssignments || []).filter(row => row.employee !== employee.id), assignment];
  return { state: revision(state, actor, 'Employee leave policy assigned', { policyAssignments }, employee.id), assignment };
}

export function leavePeriod(policy, date) {
  const month = Number(policy.yearStartMonth), year = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < month ? 1 : 0);
  const start = year + '-' + String(month).padStart(2, '0') + '-01';
  return { start, end: shiftDate((year + 1) + '-' + String(month).padStart(2, '0') + '-01', -1) };
}
const rounded = number => Math.round(number * 100) / 100;
export function allocation(policy, type, employee, asOf) {
  if (!type.paid) return null;
  const period = leavePeriod(policy, asOf);
  const joined = validDate(employee.joined) ? employee.joined : period.start;
  const eligibleFrom = shiftDate(joined, Number(policy.minServiceDays));
  if (eligibleFrom > asOf || policy.effectiveFrom > asOf) return 0;
  const start = [period.start, eligibleFrom, policy.effectiveFrom].sort().at(-1);
  if (type.allocation === 'upfront') {
    const fraction = type.prorate ? datesBetween(start, period.end).length / datesBetween(period.start, period.end).length : 1;
    return rounded(Number(type.annualDays) * fraction);
  }
  let credits = 0;
  for (let offset = 0; offset < 12; offset++) {
    const current = dateObject(period.start); current.setUTCMonth(current.getUTCMonth() + offset);
    const first = current.toISOString().slice(0, 10);
    current.setUTCMonth(current.getUTCMonth() + 1);
    const last = shiftDate(current.toISOString().slice(0, 10), -1);
    const creditDate = type.creditTiming === 'month-end' ? last : first;
    if (last < start || creditDate > asOf || last > period.end) continue;
    if (type.creditTiming === 'month-start' && first < start && !type.prorate) continue;
    credits += type.prorate && start > first ? datesBetween(start, last).length / datesBetween(first, last).length : 1;
  }
  return rounded(Number(type.annualDays) / 12 * credits);
}
export function requestDays(policy, request, holidays = []) {
  const days = datesBetween(request.from, request.to);
  const holidayKeys = new Set(holidays.map(h => normalizeHoliday(h.date)).filter(Boolean));
  const working = days.map(day => (policy.countHolidays || !holidayKeys.has(day)) && (policy.countWeeklyOffs || !policy.weeklyOffDays.includes(dateObject(day).getUTCDay())));
  const first = working.indexOf(true), last = working.lastIndexOf(true);
  const chargeableDates = days.filter((day, index) => working[index] || (policy.sandwich && first >= 0 && index > first && index < last));
  return { days: request.portion === 'full' ? chargeableDates.length : chargeableDates.length === 1 ? 0.5 : 0, chargeableDates };
}
export function normalizeHoliday(value) {
  if (validDate(value)) return value;
  // Older en-GB manual entries may use “Sept” for September.
  const match = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(String(value || '').replace(' Sept ', ' Sep '));
  if (!match) return '';
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(match[2]) + 1;
  const result = match[3] + '-' + String(month).padStart(2, '0') + '-' + match[1].padStart(2, '0');
  return validDate(result) ? result : '';
}
export function balanceFor(state, policy, type, employee, asOf, periodDate = asOf) {
  const members = quotaCodes(policy, type);
  type = quotaOwner(policy, type);
  const period = leavePeriod(policy, periodDate);
  if (asOf > period.end) asOf = period.end;
  const matches = row => {
    if (row.employee !== employee.id || row.policyId !== policy.policyId || row.from < period.start || row.from > period.end) return false;
    if (policy.types.some(current => current.code === row.typeCode)) return members.has(row.typeCode);
    // Retired component codes still consume their recorded quota in this leave year.
    const previous = row.policySnapshot?.types.find(item => item.code === row.typeCode);
    return previous?.sharedQuotaWith === type.code;
  };
  const relevant = state.requests.filter(matches);
  const used = rounded(relevant.filter(r => r.status === 'Approved').reduce((sum, row) => sum + row.days, 0));
  const pending = rounded(relevant.filter(r => r.status === 'Pending').reduce((sum, row) => sum + row.days, 0));
  // A future revision governs the request, but only today's effective quota can fund it.
  let fundingPolicy = policy, fundingType = type;
  if (policy.effectiveFrom > asOf) {
    fundingPolicy = policiesAt(state.policies, asOf).find(p => p.policyId === policy.policyId &&
      leavePeriod(p, asOf).start === period.start && applicable(p, employee) &&
      (validDate(employee.joined) ? shiftDate(employee.joined, Number(p.minServiceDays)) <= asOf : !Number(p.minServiceDays)));
    fundingType = fundingPolicy?.types.find(t => t.code === type.code && t.paid && !t.sharedQuotaWith);
  }
  const opening = state.adjustments.filter(row => matches({ ...row, from: row.cycleStart }) && row.cycleStart === period.start);
  const carryExpiry = dateObject(period.start); carryExpiry.setUTCMonth(carryExpiry.getUTCMonth() + Number(fundingType?.carryExpiryMonths || 0));
  const carry = fundingType?.carryForward && asOf >= period.start && asOf < carryExpiry.toISOString().slice(0, 10)
    ? Math.min(Number(fundingType.carryCap), opening.reduce((sum, row) => sum + row.carryDays, 0)) : 0;
  const allocated = !type.paid ? null : !fundingType || period.start > asOf ? 0 : allocation(fundingPolicy, fundingType, employee, asOf);
  return { ...period, allocated, carry: rounded(carry), used, pending, available: allocated === null ? null : rounded(allocated + carry - used - pending) };
}
export function canEditApplication(request, actor) {
  return Boolean(request && actor.employeeId && request.employee === actor.employeeId &&
    ['employee', 'hr'].includes(actor.role) && request.status === 'Pending' && request.stage === 0 &&
    !request.decisions.length && request.applicationMode !== 'behalf' &&
    (request.requesterEmployeeId ? request.requesterEmployeeId === actor.employeeId : request.requesterRole === 'employee'));
}

export function isMissedLeave(values, actor, today, original) {
  return actor.role === 'employee' && values.applicationMode !== 'behalf' && validDate(values.from) &&
    values.from < today && (!original || original.missedLeave === true);
}

export function requestApprovalRoles(request) {
  return request?.missedLeave ? ['hr'] : request?.policySnapshot.approvalRoles || [];
}

export function applicationIssues(state, values, employee, policy, actor, today, holidays = [], original) {
  const issues = [];
  if (!employee || !canSeePerson(actor, employee) || ['Exited', 'Inactive', 'Deactivated'].includes(employee.status)) return ['Choose an active employee in your scope.'];
  if (values.applicationMode === 'behalf' && !canManagePeople(actor.role)) return ['Only HR or Master admin can apply on behalf of an employee.'];
  const sameDates = original && original.from === values.from && original.to === values.to;
  const missed = isMissedLeave(values, actor, today, original);
  if (validDate(values.from) && values.from < today && !sameDates) {
    if (original) return ['Past leave dates can’t be changed.'];
    if (!missed) return ['New leave requests must start today or later.'];
    if (validDate(values.to) && values.to >= today) return ['Submit missed leave separately from leave for today or later.'];
  }
  if (actor.role === 'employee' || values.applicationMode === 'self') {
    if (!actor.employeeId || String(employee.id) !== String(actor.employeeId)) return ['Personal leave requires your own linked employee record.'];
    const assigned = employeePolicyAssignment(state, employee, values.from);
    if (!assigned.matches.length && policy && applicable(policy, employee) && Number(policy.minServiceDays) > 0 && !validDate(employee.joined)) return ['A valid joining date is required to check minimum service.'];
    if (!assigned.matches.length) return ['No applicable leave policy for the selected start date. Contact HR.'];
    if (!assigned.policy) return ['More than one leave policy matches. Ask HR to resolve your assignment.'];
    if (policy?.id !== assigned.policy.id) return ['Apply using your assigned leave policy.'];
  }
  if (!policy || !applicable(policy, employee) || policy.status !== 'Active') return ['Choose an applicable active leave policy.'];
  const active = policiesAt(state.policies, values.from).find(p => p.policyId === policy.policyId);
  if (active?.id !== policy.id) issues.push('This policy version is not effective for the selected start date.');
  const type = policy.types.find(t => t.code === values.typeCode);
  if (!type) return ['Choose a leave type from the selected policy.'];
  if (!validDate(values.from) || !validDate(values.to) || values.to < values.from || !datesBetween(values.from, values.to).length) return ['Choose a valid date range up to 366 days.'];
  const period = leavePeriod(policy, values.from);
  if (values.to > period.end) issues.push('Submit separate applications for separate leave years.');
  if (Number(policy.minServiceDays) > 0 && !validDate(employee.joined)) issues.push('A valid joining date is required to check minimum service.');
  if (validDate(employee.joined) && values.from < shiftDate(employee.joined, Number(policy.minServiceDays))) issues.push('The employee has not met the minimum service requirement.');
  if (!['full', 'first-half', 'second-half'].includes(values.portion)) issues.push('Choose a valid duration.');
  if (values.portion !== 'full' && (!type.halfDay || values.from !== values.to)) issues.push('Half-day leave must be permitted and cover a single date.');
  const duration = requestDays(policy, values, holidays);
  if (!duration.days) issues.push('The selected dates contain no chargeable leave days.');
  if (duration.days < Number(type.minDays) || duration.days > Number(type.maxDays)) issues.push('Requested duration is outside this leave type’s minimum/maximum limits.');
  if (missed && !values.reason?.trim()) issues.push('Explain why you are applying after the leave date.');
  else if (type.requireReason && duration.days > Number(type.reasonAboveDays ?? 0) && !values.reason?.trim()) issues.push('Enter a reason for this leave.');
  const noticeDays = Number(type.noticeDays);
  if (!missed && noticeDays > 0 && !(sameDates && type.code === original.typeCode) && values.from < shiftDate(today, noticeDays)) issues.push('This leave type requires ' + noticeDays + (noticeDays === 1 ? ' day' : ' days') + ' of advance notice.');
  if (Number(type.documentAfterDays) > 0 && duration.days >= Number(type.documentAfterDays) && !values.attachment) issues.push('Select a supporting document. Only its metadata is saved in this preview.');
  const overlaps = state.requests.some(row => row.employee === employee.id && ['Pending', 'Approved'].includes(row.status) && row.from <= values.to && row.to >= values.from &&
    !(row.from === row.to && values.from === values.to && row.from === values.from && row.portion !== 'full' && values.portion !== 'full' && row.portion !== values.portion));
  if (overlaps) issues.push('This employee already has overlapping pending or approved leave.');
  const balance = balanceFor(state, policy, type, employee, today, values.from);
  const owner = quotaOwner(policy, type);
  if (owner.paid && duration.days > balance.available + (owner.allowNegative ? Number(owner.negativeLimit) : 0)) issues.push('Insufficient available balance, including pending requests.');
  return issues;
}
export function submitApplication(state, values, employee, policy, actor, today, holidays = [], editing) {
  const original = editing && state.requests.find(row => row.id === editing.id);
  if (editing && (!canEditApplication(original, actor) || original.employee !== employee?.id || values.applicationMode !== 'self')) {
    throw new Error('Only your own pending request can be edited before its first approval decision.');
  }
  if (original && (original.editVersion || 0) !== (editing.editVersion || 0)) throw new Error('This request has changed. Reopen it to see the latest details.');
  const availableState = original ? { ...state, requests: state.requests.filter(row => row.id !== original.id) } : state;
  const issues = applicationIssues(availableState, values, employee, policy, actor, today, holidays, original);
  if (issues.length) throw new Error(issues[0]);
  const type = policy.types.find(t => t.code === values.typeCode);
  const { days, chargeableDates } = requestDays(policy, values, holidays);
  const attachment = values.attachment ? { name: String(values.attachment.name), type: String(values.attachment.type || ''), size: Number(values.attachment.size) } : null;
  const request = { id: id(), employee: employee.id, employeeCode: employee.code, entity: employee.entity, policyId: policy.policyId,
    policyVersionId: policy.id, policyVersion: policy.version, policySnapshot: clone(policy), typeCode: type.code, typeName: type.name,
    from: values.from, to: values.to, portion: values.portion, days, chargeableDates, reason: (values.reason || '').trim(), attachment,
    status: 'Pending', stage: 0, decisions: [], missedLeave: isMissedLeave(values, actor, today, original), requestedBy: actor.name, requesterRole: actor.role,
    applicationMode: values.applicationMode || (actor.role === 'employee' ? 'self' : 'behalf'),
    requesterEmployeeId: actor.employeeId || null, createdAt: new Date().toISOString() };
  if (original) {
    Object.assign(request, { id: original.id, createdAt: original.createdAt, requestedBy: original.requestedBy,
      requesterRole: original.requesterRole, updatedBy: actor.name, updatedAt: new Date().toISOString(), editVersion: (original.editVersion || 0) + 1 });
  }
  const requests = original ? state.requests.map(row => row.id === original.id ? request : row) : [...state.requests, request];
  return { state: revision(state, actor, original ? 'Leave application updated' : 'Leave application submitted', { requests }, request.id), request };
}
export function decideApplication(state, requestId, decision, reason, actor, people) {
  const request = state.requests.find(r => r.id === requestId);
  const employee = people.find(p => p.id === request?.employee);
  if (!request || request.status !== 'Pending') throw new Error('Only pending applications can be reviewed.');
  if (!['Approved', 'Rejected'].includes(decision)) throw new Error('Choose approve or reject.');
  const approvalRoles = requestApprovalRoles(request);
  if (actor.role === 'employee' || !canSeePerson(actor, employee) || actor.role !== approvalRoles[request.stage]) throw new Error('This application is waiting for a different approval role.');
  if (!reason.trim()) throw new Error('Enter a decision note.');
  const final = decision === 'Rejected' || request.stage === approvalRoles.length - 1;
  const updated = { ...request, status: final ? decision : 'Pending', stage: decision === 'Approved' && !final ? request.stage + 1 : request.stage,
    decisions: [...request.decisions, { role: actor.role, actor: actor.name, decision, reason: reason.trim(), at: new Date().toISOString() }] };
  return { state: revision(state, actor, 'Leave ' + (final ? decision.toLowerCase() : 'approval stage completed'), { requests: state.requests.map(r => r.id === request.id ? updated : r) }, request.id), request: updated };
}
export function withdrawApplication(state, requestId, reason, actor, people) {
  const request = state.requests.find(r => r.id === requestId);
  const person = people.find(p => p.id === request?.employee);
  if (!request || request.status !== 'Pending' || !canSeePerson(actor, person) || !(canManagePeople(actor.role) || actor.role === 'employee')) throw new Error('Only HR or the employee can withdraw a pending application.');
  if (!reason.trim()) throw new Error('Enter a withdrawal reason.');
  const updated = { ...request, status: 'Withdrawn', withdrawalReason: reason.trim(), withdrawnAt: new Date().toISOString(), withdrawnBy: actor.name };
  return { state: revision(state, actor, 'Leave application withdrawn', { requests: state.requests.map(r => r.id === request.id ? updated : r) }, request.id), request: updated };
}
export function saveCarry(state, values, actor, people, today) {
  if (!canManagePeople(actor.role)) throw new Error('Only HR can record an opening carry balance.');
  const employee = people.find(p => p.id === values.employee), policy = policiesAt(state.policies, today).find(p => p.id === values.policyVersionId);
  const type = policy?.types.find(t => t.code === values.typeCode);
  const owner = type && quotaOwner(policy, type);
  const amount = Number(values.carryDays);
  if (!employee || !policy || !applicable(policy, employee) || !owner?.carryForward || !String(values.carryDays ?? '').trim() || !Number.isFinite(amount) || amount < 0 || amount > owner.carryCap || !values.reason?.trim()) throw new Error('Choose an applicable carry-forward leave type, enter days within its cap, and give a reason.');
  const cycleStart = leavePeriod(policy, today).start;
  const members = quotaCodes(policy, type);
  if (state.adjustments.some(r => r.employee === employee.id && r.policyId === policy.policyId && members.has(r.typeCode) && r.cycleStart === cycleStart)) throw new Error('An opening carry balance is already recorded for this employee/type/year.');
  const adjustment = { id: id(), employee: employee.id, policyId: policy.policyId, typeCode: owner.code, cycleStart, carryDays: amount, reason: values.reason.trim(), actor: actor.name, at: new Date().toISOString() };
  return { state: revision(state, actor, 'Opening carry balance recorded', { adjustments: [...state.adjustments, adjustment] }, adjustment.id), adjustment };
}

const leavingDateReview = 'HR review: L requires a leaving date on or before the attendance date.';
const leftBy = (person, date) => validDate(person?.leavingDate) && person.leavingDate <= date;

export function attendanceIssues(state, people, date) {
  return state.attendance.filter(r => r.date === date).flatMap(row => {
    const person = people.find(p => p.id === row.employee);
    const leave = state.requests.find(r => r.employee === row.employee && r.status === 'Approved' && r.chargeableDates.includes(row.date));
    const issues = [];
    if (row.status === 'Employment ended') {
      if (!leftBy(person, row.date)) issues.push(leavingDateReview);
    } else if (!person || person.status === 'Exited') issues.push('Employee record needs review');
    if (leave && worked(row.status)) issues.push('Present during approved leave');
    const review = BIOMETRIC_CODES[row.biometricCode]?.review;
    if (review && row.source === 'Excel import') issues.push(row.biometricCode + ' · ' + review);
    if (row.checkIn && row.checkOut && row.checkOut <= row.checkIn) issues.push('Invalid attendance time sequence');
    return issues.map(message => ({ ...row, issue: message }));
  });
}
export function correctAttendance(state, rowId, values, reason, actor) {
  if (!canManagePeople(actor.role)) throw new Error('Only HR can correct attendance.');
  const current = state.attendance.find(row => row.id === rowId);
  if (!current) throw new Error('Attendance record not found.');
  if (!reason.trim()) throw new Error('Enter a correction reason.');
  if (!ATTENDANCE_STATUSES.includes(values.status)) throw new Error('Choose a supported attendance status.');
  const checkIn = values.checkIn || '', checkOut = values.checkOut || '';
  const keepMark = current.biometricCode && current.status === values.status && checkIn === current.checkIn && checkOut === current.checkOut;
  const problem = punchProblem(values.status, current.date, checkIn, checkOut, keepMark ? current.biometricCode : undefined);
  if (problem) throw new Error(problem);
  const hours = checkIn && checkOut ? durationHours(checkIn, checkOut) : null;
  const row = { ...current, status: values.status, checkIn, checkOut, hours, remarks: String(values.remarks || ''), source: 'HR correction',
    corrections: [...(current.corrections || []), { before: attendanceSnapshot(current), reason: reason.trim(), actor: actor.name, at: new Date().toISOString() }] };
  if (!keepMark) delete row.biometricCode;
  return { state: revision(state, actor, 'Attendance corrected', { attendance: state.attendance.map(r => r.id === rowId ? row : r) }, rowId), row };
}
export function validDateTime(value) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value || '');
  return !!match && validDate(match[1]) && Number(match[2]) < 24 && Number(match[3]) < 60;
}
export function durationHours(from, to) {
  // Wall-clock elapsed hours, not paid/OT hours. No shift/break/payroll assumptions.
  return rounded((Date.parse(to + ':00Z') - Date.parse(from + ':00Z')) / 3600000);
}
function punchProblem(status, date, checkIn, checkOut, code) {
  if (!checkIn && !checkOut) return '';
  if (!worked(status)) return code ? code + ' conflicts with a recorded punch' : 'Only Present or Half day records can contain working times.';
  if (!checkIn || !checkOut) {
    // Preserve one actual punch only when the other cell was a recognised working mark.
    const punch = checkIn || checkOut;
    if (BIOMETRIC_CODES[code]?.status === status && validDateTime(punch) && punch.slice(0, 10) === date) return '';
    return 'Enter both valid times in order, or leave both blank.';
  }
  if (!validDateTime(checkIn) || !validDateTime(checkOut) || checkOut <= checkIn) return 'Enter both valid times in order, or leave both blank.';
  if (checkIn.slice(0, 10) !== date) return 'Check-in must belong to the attendance date.';
  if (durationHours(checkIn, checkOut) > 24) return 'Attendance duration cannot exceed 24 hours.';
  return '';
}

export function validateAttendanceRows(input, people, from, to = from) {
  const seen = new Set();
  return input.map((raw, index) => {
    const employeeCode = String(raw.employeeCode || '').trim();
    const ended = raw.biometricCode === 'L' || raw.status === 'Employment ended';
    const employee = people.find(p => p.code === employeeCode && (ended || !['Exited', 'Inactive', 'Deactivated'].includes(p.status)));
    const date = String(raw.date || '').trim();
    const status = String(raw.status || '').trim();
    const mark = BIOMETRIC_CODES[raw.biometricCode];
    const checkIn = String(raw.checkIn || '').trim().replace(' ', 'T');
    const checkOut = String(raw.checkOut || '').trim().replace(' ', 'T');
    const key = employeeCode + '|' + date;
    const issues = [];
    if (!employee) issues.push('Unknown or inactive employee code');
    if (ended && !leftBy(employee, date)) issues.push(leavingDateReview);
    if (!validDate(date) || date < from || date > to) issues.push('Attendance date must match the selected date' + (from === to ? ' (' + from + ')' : ' range (' + from + ' to ' + to + ')'));
    if (validDate(employee?.joined)) {
      if (status === 'Not yet employed') {
        if (date >= employee.joined) issues.push('N conflicts with the recorded joining date');
      } else if (date < employee.joined) issues.push('Attendance is before the joining date');
    }
    if (!raw.review && !ATTENDANCE_STATUSES.includes(status)) issues.push('Unsupported attendance status');
    if (seen.has(key)) issues.push('Duplicate employee/date in this file');
    seen.add(key);
    const problem = raw.review || punchProblem(status, date, checkIn, checkOut, raw.biometricCode);
    if (problem) issues.push(problem);
    return { rowNumber: raw.rowNumber || index + 2, employee: employee?.id || '', employeeCode, entity: employee?.entity || '', date, status,
      ...(mark && { biometricCode: raw.biometricCode }),
      checkIn, checkOut, hours: checkIn && checkOut && !issues.length ? durationHours(checkIn, checkOut) : null, remarks: String(raw.remarks || '').trim().slice(0, 1000), issues };
  });
}
export const attendanceFields = ['status', 'biometricCode', 'checkIn', 'checkOut', 'remarks'];
function attendanceSnapshot(row) {
  return { status: row.status, biometricCode: row.biometricCode, checkIn: row.checkIn, checkOut: row.checkOut, hours: row.hours, remarks: row.remarks };
}
export function attendanceChange(saved, incoming) {
  const fields = attendanceFields.filter(field => (saved[field] || '') !== (incoming[field] || ''));
  if (!fields.length) return null;
  // Confirmation applies only to this exact comparison, including after a cross-tab edit.
  const token = JSON.stringify([saved.id, incoming.employee, incoming.date,
    ...attendanceFields.map(field => [saved[field] || '', incoming[field] || ''])]);
  return { fields, token };
}

export function hoursSinceImport(importedAt, now = Date.now()) {
  const timestamp = Date.parse(importedAt);
  return Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 3600000)) : null;
}

export function importAttendance(state, rows, confirmations, actor, fileName, from, to = from) {
  if (!canManagePeople(actor.role)) throw new Error('Only HR can import attendance.');
  if (confirmations !== 'skip' && !(confirmations instanceof Set)) throw new Error('Review each changed record before replacing it.');
  if (!validDate(from) || !validDate(to) || from > to || !rows.length || rows.some(r => r.issues.length || !validDate(r.date) || r.date < from || r.date > to)) throw new Error('Fix all blocking import errors before downloading JSON.');
  const next = [...state.attendance], changed = [], skipped = [];
  const period = from === to ? { date: from } : { dateFrom: from, dateTo: to, dates: [...new Set(rows.map(row => row.date))].sort() };
  const batch = { id: id(), fileName, ...period, importedAt: new Date().toISOString(), actor: actor.name, mode: 'reviewed', inserted: 0, replaced: 0, skipped: 0 };
  const indexByKey = new Map(next.map((row, index) => [row.employee + '|' + row.date, index]));
  for (const source of rows) {
    const { issues, rowNumber, ...values } = source;
    const key = values.employee + '|' + values.date;
    const index = indexByKey.get(key);
    const previous = next[index];
    if (previous) {
      const change = attendanceChange(previous, source);
      if (!change || !(confirmations instanceof Set && confirmations.has(change.token))) {
        skipped.push(source.employeeCode);
        batch.skipped++;
        continue;
      }
    }
    const row = { ...values, id: previous?.id || id(), source: 'Excel import', importId: batch.id,
      corrections: previous ? [...(previous.corrections || []), { before: attendanceSnapshot(previous), reason: 'Explicit replacement during Excel import', actor: actor.name, at: batch.importedAt }] : [] };
    if (previous) { next[index] = row; batch.replaced++; } else { indexByKey.set(key, next.length); next.push(row); batch.inserted++; }
    changed.push(row);
  }
  return { state: revision(state, actor, 'Attendance import completed', { attendance: next, imports: [...state.imports, batch] }, batch.id), batch, changed, skipped };
}
