import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approvePolicy, allocation, applicationIssues, assignEmployeePolicy, employeePolicyAssignment, attendanceChange, hoursSinceImport, attendanceIssues, balanceFor, correctAttendance, dayKey, decideApplication,
  emptyState, exportEnvelope, importAttendance, leavePeriod, policiesAt, policyDraft, policyIssues, readState,
  requestDays, saveCarry, savePolicy, saveState, storageKey, submitApplication, validateAttendanceRows, withdrawApplication,
} from '../src/features/attendance-leave/model.js';
import { emptyWorkspace, employmentTypeOptions, linkedHrEmployee, tenantEmployees } from '../src/tenantWorkspaceModel.js';
const today = '2026-12-10';
const people = [{ id: 'e1', code: 'HV001', name: 'Alex Demo', entity: 'company-a', outlet: 'outlet-a', department: 'HK', joined: '2020-01-01', status: 'Active', employmentType: 'Permanent' },
  { id: 'e2', code: 'HV002', name: 'Sam Demo', entity: 'company-b', outlet: 'outlet-b', department: 'KIT', joined: '2020-01-01', status: 'Active' }];
const hr = { role: 'hr', name: 'HR Demo' };
const master = { role: 'master', name: 'Master admin' };
const employee = { role: 'employee', employeeId: 'e1', name: 'Alex Demo' };

test('the directory resolves employment types from current and older employee records for leave coverage', () => {
  const setup = { entities: [], outlets: [], employmentTypes: ['Seasonal', 'Contract'],
    employeeImport: { importedRecords: [
      { employee_number: '1', employment_type_code: 'Seasonal' },
      { employee_number: '2', employment_type: 'Permanent' },
      { employee_number: '3' },
    ] } };
  const directory = tenantEmployees({ code: 'DEMO' }, setup, emptyWorkspace());
  assert.deepEqual(directory.map(person => person.employmentType), ['Seasonal', 'Permanent', 'Unspecified']);
  assert.equal(employmentTypeOptions(setup).filter(value => value === 'Contract').length, 1);
  assert.ok(employmentTypeOptions(setup).includes('Seasonal'));
  const { state, policy } = configured({ employmentTypes: ['Seasonal'] });
  assert.equal(employeePolicyAssignment(state, directory[0], today).policy.id, policy.id);
  assert.equal(employeePolicyAssignment(state, directory[2], today).policy, undefined);
});

test('one range import saves one batch and reviews repeat uploads per employee and day', () => {
  const from = '2026-12-14', middle = '2026-12-15', to = '2026-12-16';
  const records = [from, to].map(date => ({ employeeCode: 'HV001', date, status: 'Present' }));
  const rows = validateAttendanceRows(records, people, from, to);
  const save = (state, records, confirmed = new Set()) => importAttendance(state, records, confirmed, hr, 'report.xlsx', from, to);
  const first = save(emptyState('demo'), rows);
  assert.equal(first.state.imports.length, 1);
  assert.deepEqual(first.batch.dates, [from, to]);
  assert.equal(first.batch.dateFrom, from);
  assert.equal(first.batch.dateTo, to);
  assert.equal(first.changed.length, 2);
  assert.ok(first.state.attendance.every(row => row.importId === first.batch.id && row.date !== middle));
  const repeated = save(first.state, rows);
  assert.equal(repeated.batch.skipped, 2);
  assert.deepEqual(repeated.changed, []);
  const changes = rows.map(row => ({ ...row, status: 'Absent' }));
  const confirmed = new Set([attendanceChange(first.changed[1], changes[1]).token]);
  const corrected = save(repeated.state, changes, confirmed);
  assert.equal(corrected.batch.replaced, 1);
  assert.equal(corrected.batch.skipped, 1);
  assert.deepEqual(corrected.state.attendance.map(row => row.status), ['Present', 'Absent']);
  assert.throws(() => save(first.state, [...rows, { ...rows[0], date: '2026-12-17' }]), /blocking import errors/);
  assert.equal(first.state.imports.length, 1);
});
function configured(patch = {}, typePatch = {}) {
  const draft = { ...policyDraft(today), name: 'Operations leave', code: 'OPS', ...patch };
  draft.types = [{ ...draft.types[0], ...typePatch }];
  const saved = savePolicy(emptyState('tenant-a'), draft, hr);
  return approvePolicy(saved.state, saved.policy.id, master);
}
const application = { from: '2026-12-14', to: '2026-12-15', typeCode: 'CL', portion: 'full', reason: 'Personal leave' };

test('Riya cannot change an existing request to a different past date range', () => {
  const { state, policy } = configured();
  const riya = { ...people[0], id: 'import-DINE-00001', name: 'Riya Demo', code: 'DINE-00001' };
  const actor = { role: 'employee', name: riya.name, employeeId: riya.id };
  const values = { ...application, applicationMode: 'self', from: '2026-12-15', to: '2026-12-15' };
  const saved = submitApplication(state, values, riya, policy, actor, values.from);
  const asOf = '2026-12-18';
  const extended = { ...values, to: '2026-12-16' };
  assert.deepEqual(applicationIssues(state, extended, riya, policy, actor, asOf, [], saved.request), ['Past leave dates can’t be changed.']);
  const edited = submitApplication(saved.state, { ...values, reason: 'Updated reason' }, riya, policy, actor, asOf, [], saved.request);
  assert.equal(edited.request.reason, 'Updated reason');
  assert.equal(edited.request.id, saved.request.id);
  assert.equal(submitApplication(state, { ...values, from: asOf, to: asOf }, riya, policy, actor, asOf).request.days, 1);
});

test('Riya can file missed leave with a reason for HR, including under a policy requiring advance notice and GM approval', () => {
  const { state, policy } = configured({ approvalRoles: ['gm'] }, { noticeDays: 3, requireReason: false });
  const asOf = '2026-12-18';
  const riya = { ...people[0], id: 'import-DINE-00001', name: 'Riya Demo', code: 'DINE-00001' };
  const actor = { role: 'employee', employeeId: riya.id, name: riya.name };
  const values = { ...application, applicationMode: 'self', from: '2026-12-16', to: '2026-12-16', reason: 'I missed applying while travelling.' };
  const send = (changes, current = state) => submitApplication(current, { ...values, ...changes }, riya, policy, actor, asOf);
  assert.throws(() => send({ reason: '  ' }), /Explain why/);
  assert.throws(() => send({ to: asOf }), /separately/);
  assert.throws(() => send({ from: asOf, to: asOf }), /advance notice/);
  const saved = send({});
  assert.equal(saved.request.status, 'Pending');
  assert.equal(saved.request.missedLeave, true);
  assert.equal(saved.request.reason, values.reason);
  assert.deepEqual(saved.request.policySnapshot.approvalRoles, ['gm']);
  assert.throws(() => send({}, saved.state), /overlapping/);
  assert.throws(() => submitApplication(saved.state, { ...values, reason: ' ' }, riya, policy, actor, asOf, [], saved.request), /Explain why/);
  const decide = (reviewer, decision) => decideApplication(saved.state, saved.request.id, decision, 'Reviewed late application', reviewer, [riya]);
  assert.throws(() => decide({ role: 'gm', name: 'GM' }, 'Approved'), /different approval role/);
  const approved = decide(hr, 'Approved');
  assert.equal(approved.request.status, 'Approved');
  assert.equal(balanceFor(approved.state, policy, policy.types[0], riya, asOf).used, 1);
  const rejected = decide(hr, 'Rejected');
  assert.equal(balanceFor(rejected.state, policy, policy.types[0], riya, asOf).pending, 0);
});

test('personal request edits reuse the same reservation and become read-only after a decision', () => {
  const { state, policy } = configured({ approvalRoles: ['hr', 'gm'] }, { annualDays: 2 });
  const values = { ...application, applicationMode: 'self' };
  const original = submitApplication(state, values, people[0], policy, employee, today);
  const edit = (current, request, changes = {}, who = employee) =>
    submitApplication(current, { ...values, ...changes }, people[0], policy, who, today, [], request);
  const updated = edit(original.state, original.request, { reason: 'Updated reason' });
  assert.equal(updated.state.requests.length, 1);
  assert.equal(updated.request.id, original.request.id);
  assert.equal(updated.request.createdAt, original.request.createdAt);
  assert.equal(updated.request.reason, 'Updated reason');
  assert.equal(balanceFor(updated.state, policy, policy.types[0], people[0], today).available, 0);
  const shorter = edit(updated.state, updated.request, { to: values.from });
  assert.equal(shorter.request.days, 1);
  assert.equal(balanceFor(shorter.state, policy, policy.types[0], people[0], today).available, 1);
  assert.throws(() => edit(updated.state, original.request), /changed/);
  assert.throws(() => edit(original.state, original.request, {}, { ...employee, employeeId: 'e2' }), /own pending/);
  assert.throws(() => edit(original.state, original.request, { to: '2026-12-16' }), /Insufficient/);
  const first = decideApplication(updated.state, updated.request.id, 'Approved', 'Reviewed', hr, people);
  assert.equal(first.request.status, 'Pending');
  assert.throws(() => edit(first.state, updated.request), /first approval/);
  const approved = decideApplication(first.state, first.request.id, 'Approved', 'Confirmed', { role: 'gm', name: 'GM' }, people);
  assert.throws(() => edit(approved.state, updated.request), /first approval/);
  for (const terminal of [decideApplication(updated.state, updated.request.id, 'Rejected', 'Reviewed', hr, people),
    withdrawApplication(updated.state, updated.request.id, 'Cancelled', employee, people)]) {
    assert.throws(() => edit(terminal.state, updated.request), /first approval/);
  }
});

test('HR personal leave requires a live employee link and reserves only that employee’s balance', () => {
  const { state, policy } = configured();
  const manager = people[1];
  const workspace = { hrManagerEmployeeId: manager.id };
  assert.equal(linkedHrEmployee(workspace, people), manager);
  assert.equal(linkedHrEmployee({}, people), undefined);
  assert.equal(linkedHrEmployee(workspace, [people[0]]), undefined);
  assert.equal(linkedHrEmployee(workspace, [{ ...manager, status: 'Exited' }]), undefined);
  assert.equal(linkedHrEmployee(workspace, [{ ...manager, hasStableId: false }]), undefined);
  const actor = { ...hr, employeeId: manager.id };
  const mine = { ...application, applicationMode: 'self' };
  assert.throws(() => submitApplication(state, mine, manager, policy, hr, today), /own linked/);
  assert.throws(() => submitApplication(state, mine, people[0], policy, actor, today), /own linked/);
  const available = (data, person) => balanceFor(data, policy, policy.types[0], person, today, application.from).available;
  const personal = submitApplication(state, mine, manager, policy, actor, today);
  assert.equal(personal.request.requesterRole, 'hr');
  assert.equal(personal.request.applicationMode, 'self');
  assert.equal(available(personal.state, manager), available(state, manager) - personal.request.days);
  assert.equal(available(personal.state, people[0]), available(state, people[0]));
  const behalf = { ...application, applicationMode: 'behalf' };
  assert.throws(() => submitApplication(state, behalf, people[0], policy, employee, today), /on behalf/);
  const submitted = submitApplication(personal.state, behalf, people[0], policy, actor, today);
  assert.equal(submitted.request.requesterEmployeeId, manager.id);
  assert.equal(submitted.request.employee, people[0].id);
  assert.equal(available(submitted.state, manager), available(personal.state, manager));
});

test('employee policy follows effective coverage and HR resolves overlapping policies for one employee', () => {
  const first = configured();
  const saved = savePolicy(first.state, { ...policyDraft(application.from), code: 'SECOND', name: 'Second policy' }, hr);
  assert.equal(employeePolicyAssignment(saved.state, people[0], application.from).policy.id, first.policy.id);
  const second = approvePolicy(saved.state, saved.policy.id, master);
  assert.equal(employeePolicyAssignment(second.state, people[0], today).policy.id, first.policy.id);
  assert.equal(employeePolicyAssignment(second.state, people[0], application.from).policy, undefined);
  assert.throws(() => submitApplication(second.state, application, people[0], first.policy, employee, today), /resolve/);
  assert.throws(() => assignEmployeePolicy(second.state, people[0], application.from, second.policy.policyId, employee), /Only HR/);
  assert.throws(() => assignEmployeePolicy(second.state, people[0], today, second.policy.policyId, hr), /overlaps/);
  const resolved = assignEmployeePolicy(second.state, people[0], application.from, second.policy.policyId, hr);
  const storage = memory();
  saveState(resolved.state, 0, storage);
  const restored = readState('tenant-a', storage).state;
  assert.equal(employeePolicyAssignment(restored, people[1], application.from).policy, undefined);
  assert.equal(employeePolicyAssignment(restored, people[0], today).policy.id, first.policy.id);
  assert.throws(() => submitApplication(restored, application, people[0], first.policy, employee, today), /assigned leave policy/);
  assert.equal(submitApplication(restored, application, people[0], second.policy, employee, application.from).request.policyVersionId, second.policy.id);
  const revision = savePolicy(restored, { ...second.policy, reason: 'Coverage changed', designations: ['MGR'], effectiveFrom: '2026-12-17' }, hr);
  const updated = approvePolicy(revision.state, revision.policy.id, master);
  assert.equal(employeePolicyAssignment(updated.state, people[0], '2026-12-17').policy.id, first.policy.id);
});

test('employee policy excludes ineligible service periods and supports previously saved workspaces', () => {
  const { policy, state } = configured({ minServiceDays: 5 });
  const person = { ...people[0], joined: today };
  const legacy = { ...state };
  delete legacy.policyAssignments;
  assert.equal(employeePolicyAssignment(legacy, person, today).matches.length, 0);
  assert.equal(employeePolicyAssignment(legacy, person, '2026-12-15').policy.id, policy.id);
});

test('policy drafts survive reload, support edits and require a separate reviewer before use', () => {
  const draft = { ...policyDraft(today), name: 'Staff leave', code: 'STAFF', designations: ['REC'] };
  const saved = savePolicy(emptyState('demo'), draft, hr);
  const storage = memory();
  saveState(saved.state, 0, storage);
  const restored = readState('demo', storage).state;
  assert.deepEqual(policiesAt(restored.policies, today), []);
  assert.throws(() => approvePolicy(restored, saved.policy.id, hr), /Master admin/);
  assert.throws(() => savePolicy(restored, saved.policy, master), /Only the HR Manager/);
  const oldDraft = { ...saved.policy, editorRole: 'master' };
  const legacyState = { ...restored, policies: [oldDraft] };
  assert.throws(() => approvePolicy(legacyState, oldDraft.id, master), /HR Manager/);
  const resaved = savePolicy(legacyState, oldDraft, hr);
  assert.equal(approvePolicy(resaved.state, oldDraft.id, master).policy.approvalStatus, 'Approved');
  assert.throws(() => approvePolicy(restored, saved.policy.id, employee), /approval/);
  const edited = savePolicy(restored, { ...saved.policy, description: 'Updated draft' }, hr);
  assert.equal(edited.state.policies.length, 1);
  assert.equal(edited.policy.id, saved.policy.id);
  const approved = approvePolicy(edited.state, edited.policy.id, master);
  assert.equal(approved.policy.approvedBy, master.name);
  assert.throws(() => approvePolicy(approved.state, edited.policy.id, master));
  const eligible = { ...people[0], designation: 'REC' };
  assert.deepEqual(applicationIssues(approved.state, application, eligible, approved.policy, employee, today), []);
  assert.match(applicationIssues(approved.state, application, people[0], approved.policy, employee, today).join(), /applicable/);
  const revision = savePolicy(approved.state, { ...approved.policy, effectiveFrom: '2026-12-11', reason: 'Annual review' }, hr);
  assert.equal(policiesAt(revision.state.policies, '2026-12-12')[0].id, approved.policy.id);
  const legacy = { ...approved.policy };
  delete legacy.approvalStatus;
  delete legacy.designations;
  assert.equal(policiesAt([legacy], today)[0].id, legacy.id);
});

test('reason threshold uses strictly greater chargeable days, including fractional days', () => {
  const { state, policy } = configured({}, { reasonAboveDays: 1 });
  const oneDay = { ...application, to: application.from, reason: '' };
  assert.deepEqual(applicationIssues(state, oneDay, people[0], policy, employee, today), []);
  assert.deepEqual(applicationIssues(state, { ...oneDay, portion: 'first-half' }, people[0], policy, employee, today), []);
  assert.match(applicationIssues(state, { ...application, reason: '' }, people[0], policy, employee, today).join(), /reason/);
});

test('combo types reserve and spend one quota, share opening carry, and release rejected requests', () => {
  const draft = { ...policyDraft(today), name: 'Combined leave', code: 'COMBO' };
  const base = { ...draft.types[0], annualDays: 2, carryForward: true, carryCap: 2, carryExpiryMonths: 12 };
  draft.types = [base, { ...base, code: 'SL', name: 'Sick leave', annualDays: 20, sharedQuotaWith: 'CL' }];
  const saved = savePolicy(emptyState('demo'), draft, hr);
  const { state, policy } = approvePolicy(saved.state, saved.policy.id, master);
  const [casual, sick] = policy.types;
  const requested = submitApplication(state, { ...application, typeCode: 'SL' }, people[0], policy, employee, today);
  assert.equal(balanceFor(requested.state, policy, casual, people[0], today).available, 0);
  const next = { ...application, from: '2026-12-16', to: '2026-12-16' };
  assert.match(applicationIssues(requested.state, next, people[0], policy, employee, today).join(), /Insufficient/);
  const approved = decideApplication(requested.state, requested.request.id, 'Approved', 'Reviewed', hr, people);
  assert.equal(balanceFor(approved.state, policy, casual, people[0], today).used, 2);
  const rejected = decideApplication(requested.state, requested.request.id, 'Rejected', 'Reschedule', hr, people);
  assert.equal(balanceFor(rejected.state, policy, sick, people[0], today).available, 2);
  const opening = { policyVersionId: policy.id, typeCode: 'SL', employee: people[0].id, carryDays: 1, reason: 'Opening' };
  const carry = saveCarry(state, opening, hr, people, today);
  assert.equal(balanceFor(carry.state, policy, sick, people[0], today).available, 3);
  assert.throws(() => saveCarry(carry.state, { ...opening, typeCode: 'CL' }, hr, people, today), /already recorded/);
  assert.match(policyIssues({ ...draft, types: [{ ...base, sharedQuotaWith: 'SL' }, sick] }).join(), /own quota/);
});
const validRows = () => validateAttendanceRows([{ employeeCode: 'HV001', date: today, status: 'Present', checkIn: today + ' 09:00', checkOut: today + ' 18:00', remarks: '' }], people, today);
function memory() { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; }

test('workspace date follows the group timezone at a UTC midnight boundary', () => {
  assert.equal(dayKey('Asia/Kolkata', new Date('2026-12-09T20:00:00Z')), today);
  assert.equal(dayKey('America/New_York', new Date('2026-12-10T01:00:00Z')), '2026-12-09');
});
test('attendance validation rejects foreign staff, previous dates, duplicates, invalid statuses and invalid times', () => {
  const raw = { employeeCode: 'HV001', date: today, status: 'Present', checkIn: today + ' 09:00', checkOut: today + ' 18:00' };
  assert.deepEqual(validRows()[0].issues, []);
  assert.equal(validRows()[0].hours, 9);
  for (const patch of [{ employeeCode: 'FOREIGN' }, { date: '2026-12-09' }, { status: 'Unknown' }, { checkOut: today + ' 08:00' }, { checkIn: today + ' 25:00' }, { checkOut: '' }, { status: 'Absent' }]) {
    assert.ok(validateAttendanceRows([{ ...raw, ...patch }], people, today)[0].issues.length);
  }
  assert.match(validateAttendanceRows([raw, raw], people, today)[1].issues.join(), /Duplicate/);
});
test('status-only attendance is valid and overnight records carry explicit checkout dates', () => {
  const statusOnly = validateAttendanceRows([{ employeeCode: 'HV001', date: today, status: 'Present' }], people, today)[0];
  assert.equal(statusOnly.hours, null); assert.deepEqual(statusOnly.issues, []);
  const night = validateAttendanceRows([{ employeeCode: 'HV001', date: today, status: 'Present', checkIn: today + ' 23:00', checkOut: '2026-12-11 07:00' }], people, today)[0];
  assert.equal(night.hours, 8); assert.deepEqual(night.issues, []);
});
test('reimporting skips or explicitly replaces and retains flat previous values', () => {
  const imported = importAttendance(emptyState('tenant-a'), validRows(), 'skip', hr, 'attendance.xlsx', today);
  const skipped = importAttendance(imported.state, validRows(), 'skip', hr, 'again.xlsx', today);
  assert.equal(skipped.state.attendance.length, 1); assert.equal(skipped.batch.skipped, 1);
  const nextRows = validateAttendanceRows([{ employeeCode: 'HV001', date: today, status: 'Absent' }], people, today);
  const replaced = importAttendance(skipped.state, nextRows, new Set([attendanceChange(skipped.state.attendance[0], nextRows[0]).token]), hr, 'correction.xlsx', today);
  assert.equal(replaced.state.attendance[0].id, imported.state.attendance[0].id);
  assert.equal(replaced.state.attendance[0].corrections[0].before.status, 'Present');
  assert.equal(replaced.state.attendance[0].corrections[0].before.corrections, undefined);
  assert.throws(() => importAttendance(imported.state, validRows(), 'skip', employee, 'x', today), /Only HR/);
});
test('policy validation prevents invalid amounts, duplicate types and ambiguous version dates', () => {
  const { state, policy } = configured();
  assert.equal(policy.version, 1);
  assert.ok(policyIssues({ ...policy, types: [policy.types[0], policy.types[0]] }, state.policies).length);
  assert.throws(() => savePolicy(state, { ...policy, reason: 'Change', effectiveFrom: today }, hr), /after the previous/);
  assert.throws(() => savePolicy(state, { ...policy, reason: '', effectiveFrom: '2026-12-11' }, hr), /reason/);
  assert.throws(() => savePolicy(state, { ...policyDraft(today), name: 'Bad', code: 'BAD', types: [{ ...policy.types[0], annualDays: -2 }] }, hr), /non-negative/);
  assert.throws(() => savePolicy(state, { ...policy, reason: 'test' }, employee), /Only the HR Manager/);
});
test('a scheduled policy revision cannot rewrite previous versions or existing application snapshots', () => {
  const first = configured();
  const submitted = submitApplication(first.state, application, people[0], first.policy, employee, today);
  const before = JSON.stringify(submitted.request.policySnapshot);
  const revisionDraft = savePolicy(submitted.state, { ...first.policy, effectiveFrom: '2026-12-16', reason: 'New allowance', types: [{ ...first.policy.types[0], annualDays: 20 }] }, hr);
  const revised = approvePolicy(revisionDraft.state, revisionDraft.policy.id, master);
  assert.equal(revised.policy.version, 2);
  assert.equal(policiesAt(revised.state.policies, '2026-12-15')[0].version, 1);
  assert.equal(policiesAt(revised.state.policies, '2026-12-16')[0].version, 2);
  assert.equal(JSON.stringify(revised.state.requests[0].policySnapshot), before);
});
test('Asha and Sam can request 18 Dec under v3 using their own earned v2 quota on 17 Dec', () => {
  const asOf = '2026-12-17', tomorrow = '2026-12-18';
  const initial = configured({ effectiveFrom: '2026-12-01', yearStartMonth: 1 });
  function revise(previous, effectiveFrom, annualDays) {
    const draft = { ...previous.policy, effectiveFrom, reason: 'December update',
      types: [{ ...previous.policy.types[0], annualDays }] };
    const saved = savePolicy(previous.state, draft, hr);
    return approvePolicy(saved.state, saved.policy.id, master);
  }
  const second = revise(initial, asOf, 12);
  const third = revise(second, tomorrow, 12);
  const asha = { ...people[0], name: 'Asha Joseph', joined: '2026-12-01' };
  const sam = { ...people[1], name: 'Sam Sharma', joined: asOf };
  const account = (state, person, date) => {
    const { policy } = employeePolicyAssignment(state, person, date);
    return balanceFor(state, policy, policy.types[0], person, asOf, date);
  };
  for (const person of [asha, sam]) {
    assert.equal(account(third.state, person, asOf).available, 12);
    assert.equal(account(third.state, person, tomorrow).available, 12);
  }
  const request = { ...application, from: tomorrow, to: '2026-12-19', applicationMode: 'self' };
  const applied = submitApplication(third.state, request, asha, third.policy, employee, asOf);
  assert.equal(applied.request.policyVersion, 3);
  assert.equal(account(applied.state, asha, tomorrow).available, 10);
  assert.equal(account(applied.state, asha, asOf).pending, 2);
  const approved = decideApplication(applied.state, applied.request.id, 'Approved', 'Reviewed', hr, [asha, sam]);
  assert.equal(account(approved.state, asha, tomorrow).used, 2);
  assert.equal(account(approved.state, asha, tomorrow).available, 10);
  assert.equal(account(approved.state, sam, tomorrow).available, 12);
  const personal = submitApplication(approved.state, request, sam, third.policy, { ...hr, employeeId: sam.id }, asOf);
  assert.equal(account(personal.state, sam, tomorrow).available, 10);
  assert.equal(account(personal.state, asha, tomorrow).available, 10);
  const increased = revise(third, '2026-12-20', 20);
  assert.equal(account(increased.state, asha, '2026-12-20').allocated, 12);
  assert.equal(account(increased.state, asha, '2027-01-01').allocated, 0);
  assert.equal(account(increased.state, { ...asha, joined: tomorrow }, tomorrow).allocated, 0);
});

test('calendar duration honours holidays, weekly offs, intervening-day rules and half-days', () => {
  const { policy } = configured({ weeklyOffDays: [0, 6] });
  const range = { from: '2026-12-11', to: '2026-12-14', portion: 'full' };
  assert.equal(requestDays(policy, range).days, 2);
  assert.equal(requestDays({ ...policy, sandwich: true }, range).days, 4);
  assert.equal(requestDays(policy, range, [{ date: '14 Dec 2026' }]).days, 1);
  assert.equal(requestDays(policy, { from: '2026-12-14', to: '2026-12-14', portion: 'first-half' }).days, 0.5);
});
test('monthly accrual uses credit timing while upfront allocation can be prorated', () => {
  const { policy } = configured({ effectiveFrom: '2026-04-01' });
  const type = { ...policy.types[0], allocation: 'monthly', annualDays: 12 };
  assert.equal(allocation(policy, { ...type, creditTiming: 'month-start' }, people[0], today), 9);
  assert.equal(allocation(policy, { ...type, creditTiming: 'month-end' }, people[0], today), 8);
  assert.ok(allocation(policy, { ...type, allocation: 'upfront', prorate: true }, { ...people[0], joined: '2026-10-01' }, today) < 12);
});
test('application validation checks balance, scope, eligibility, overlaps, notice and document metadata', () => {
  const { state, policy } = configured();
  assert.deepEqual(applicationIssues(state, application, people[0], policy, employee, today), []);
  assert.match(applicationIssues(state, application, people[1], policy, employee, today)[0], /scope/);
  assert.ok(applicationIssues(state, { ...application, from: '2026-12-09' }, people[0], policy, employee, today).length);
  assert.ok(applicationIssues(state, { ...application, from: '2027-03-31', to: '2027-04-02' }, people[0], policy, employee, today).some(issue => issue.includes('leave years')));
  const submitted = submitApplication(state, application, people[0], policy, employee, today);
  assert.ok(applicationIssues(submitted.state, application, people[0], policy, employee, today).some(issue => issue.includes('overlapping')));
  const strict = configured({}, { documentAfterDays: 2, noticeDays: 10 });
  const issues = applicationIssues(strict.state, application, people[0], strict.policy, employee, today);
  assert.ok(issues.some(issue => issue.includes('document')));
  assert.ok(issues.some(issue => issue.includes('advance notice')));
});
test('opposite halves can coexist but duplicate halves and full-day overlaps cannot', () => {
  const { state, policy } = configured();
  const half = { ...application, to: application.from, portion: 'first-half' };
  const first = submitApplication(state, half, people[0], policy, employee, today);
  assert.deepEqual(applicationIssues(first.state, { ...half, portion: 'second-half' }, people[0], policy, employee, today), []);
  assert.ok(applicationIssues(first.state, half, people[0], policy, employee, today).some(issue => issue.includes('overlapping')));
});
test('inactive people cannot apply and minimum-service policies require an actual joining date', () => {
  const { state, policy } = configured({ minServiceDays: 30 });
  assert.ok(applicationIssues(state, application, { ...people[0], joined: '' }, policy, employee, today).some(issue => issue.includes('joining date')));
  assert.match(applicationIssues(state, application, { ...people[0], status: 'Inactive' }, policy, employee, today)[0], /active employee/);
  const rows = validateAttendanceRows([{ employeeCode: 'HV001', date: today, status: 'Present' }], [{ ...people[0], status: 'Inactive' }], today);
  assert.ok(rows[0].issues.some(issue => issue.includes('inactive')));
});
test('pending requests reserve balance and rejection/withdrawal releases it', () => {
  const { state, policy } = configured();
  const submitted = submitApplication(state, application, people[0], policy, employee, today);
  assert.equal(balanceFor(submitted.state, policy, policy.types[0], people[0], today).available, 10);
  const withdrawn = withdrawApplication(submitted.state, submitted.request.id, 'Plans changed', employee, people);
  assert.equal(balanceFor(withdrawn.state, policy, policy.types[0], people[0], today).available, 12);
  const rejected = decideApplication(submitted.state, submitted.request.id, 'Rejected', 'Cover needed', hr, people);
  assert.equal(balanceFor(rejected.state, policy, policy.types[0], people[0], today).pending, 0);
});
test('future leave years cannot borrow or repeatedly spend the current year allowance', () => {
  const { state, policy } = configured();
  const future = { ...application, from: '2027-04-05', to: '2027-04-06' };
  assert.equal(balanceFor(state, policy, policy.types[0], people[0], today, future.from).available, 0);
  assert.ok(applicationIssues(state, future, people[0], policy, employee, today).some(issue => issue.includes('Insufficient')));
});
test('two-stage approvals enforce role and department and final approval updates used days', () => {
  const { state, policy } = configured({ approvalRoles: ['head', 'hr'] });
  const submitted = submitApplication(state, application, people[0], policy, employee, today);
  assert.throws(() => decideApplication(submitted.state, submitted.request.id, 'Approved', 'Fine', hr, people), /different approval role/);
  assert.throws(() => decideApplication(submitted.state, submitted.request.id, 'Approved', 'Fine', { role: 'head', department: 'KIT', name: 'Other HOD' }, people), /different approval role/);
  const first = decideApplication(submitted.state, submitted.request.id, 'Approved', 'Team coverage ready', { role: 'head', department: 'HK', name: 'HK HOD' }, people);
  assert.equal(first.request.status, 'Pending'); assert.equal(first.request.stage, 1);
  const final = decideApplication(first.state, first.request.id, 'Approved', 'Approved by HR', hr, people);
  assert.equal(final.request.status, 'Approved');
  const balance = balanceFor(final.state, policy, policy.types[0], people[0], today);
  assert.equal(balance.used, 2); assert.equal(balance.pending, 0);
  assert.throws(() => decideApplication(final.state, final.request.id, 'Rejected', 'No', hr, people), /Only pending/);
});
test('opening carry is explicit, capped, expiring and cannot be duplicated', () => {
  const { state, policy } = configured({ effectiveFrom: '2026-04-01' }, { carryForward: true, carryCap: 5, carryExpiryMonths: 12 });
  const values = { employee: 'e1', policyVersionId: policy.id, typeCode: 'CL', carryDays: 3, reason: 'Previous-year agreed amount' };
  for (const incomplete of [{ reason: '  ' }, { carryDays: '' }]) {
    assert.throws(() => saveCarry(state, { ...values, ...incomplete }, hr, people, today), /give a reason/);
  }
  const opened = saveCarry(state, values, hr, people, today);
  assert.equal(opened.adjustment.reason, values.reason);
  assert.equal(balanceFor(opened.state, policy, policy.types[0], people[0], today).carry, 3);
  assert.throws(() => saveCarry(opened.state, values, hr, people, today), /already recorded/);
  assert.throws(() => saveCarry(state, { ...values, carryDays: 6 }, hr, people, today), /within its cap/);
  const expiredType = { ...policy.types[0], carryExpiryMonths: 3 };
  assert.equal(balanceFor(opened.state, policy, expiredType, people[0], today).carry, 0);
});
test('exceptions identify an approved-leave conflict and HR correction retains history', () => {
  const { state, policy } = configured();
  const onToday = { ...application, from: today, to: today };
  const submitted = submitApplication(state, onToday, people[0], policy, employee, today);
  const approved = decideApplication(submitted.state, submitted.request.id, 'Approved', 'Approved', hr, people);
  const imported = importAttendance(approved.state, validRows(), 'skip', hr, 'attendance.xlsx', today);
  assert.equal(attendanceIssues(imported.state, people, today)[0].issue, 'Present during approved leave');
  const corrected = correctAttendance(imported.state, imported.changed[0].id, { status: 'On leave', checkIn: '', checkOut: '', remarks: 'Aligned with approved request' }, 'Verified approved leave', hr);
  assert.equal(attendanceIssues(corrected.state, people, today).length, 0);
  assert.equal(corrected.row.corrections[0].before.status, 'Present');
  assert.throws(() => correctAttendance(imported.state, imported.changed[0].id, { status: 'Absent' }, 'No', employee), /Only HR/);
});
test('local storage isolates groups, restores revisions, rejects stale writes and preserves corrupt records', () => {
  const storage = memory(), configuredState = configured().state;
  saveState(configuredState, 0, storage);
  assert.equal(readState('tenant-a', storage).state.policies.length, 1);
  assert.equal(readState('tenant-b', storage).state.policies.length, 0);
  assert.throws(() => saveState({ ...configuredState, revision: 2 }, 0, storage), /Another tab/);
  storage.setItem(storageKey('tenant-b'), '{broken');
  assert.equal(readState('tenant-b', storage).writable, false);
  assert.throws(() => saveState(emptyState('tenant-b'), 0, storage), /not been overwritten/);
  assert.equal(storage.getItem(storageKey('tenant-b')), '{broken');
  assert.throws(() => saveState(configuredState, 0, { getItem: () => null, setItem() { throw new Error('quota'); } }), /Nothing was saved/);
});
test('export carries tenant/version/operation and document metadata never includes file contents', () => {
  const { state, policy } = configured();
  const saved = submitApplication(state, { ...application, attachment: { name: 'note.pdf', size: 12, type: 'application/pdf', contents: 'PRIVATE FILE' } }, people[0], policy, employee, today);
  const json = exportEnvelope(saved.state, 'leave-application', saved.request);
  assert.equal(json.tenantId, 'tenant-a'); assert.equal(json.backendConnected, false);
  assert.equal(json.schemaVersion, 1); assert.equal(json.operation, 'leave-application');
  assert.equal(JSON.stringify(json).includes('PRIVATE FILE'), false);
});

test('attendance freshness uses the successful import timestamp, including the exact 24-hour boundary', () => {
  const start = '2026-12-15T23:50:00+05:30';
  assert.equal(hoursSinceImport(null), null);
  assert.equal(hoursSinceImport(start, Date.parse(start) + 86400000 - 1), 23);
  assert.equal(hoursSinceImport(start, Date.parse(start) + 86400000), 24);
});

test('confirmations are per difference and expire if the saved or incoming values change', () => {
  const two = [validRows()[0], { ...validRows()[0], employee: 'e2', employeeCode: 'HV002' }];
  const first = importAttendance(emptyState('test'), two, 'skip', hr, 'first.xlsx', today);
  const updates = two.map(row => ({ ...row, remarks: 'Updated' }));
  const token = attendanceChange(first.state.attendance[0], updates[0]).token;
  const result = importAttendance(first.state, updates, new Set([token]), hr, 'again.xlsx', today);
  assert.deepEqual(result.state.attendance.map(r => r.remarks), ['Updated', two[1].remarks]);
  assert.equal(result.batch.replaced, 1);
  assert.equal(attendanceChange(result.state.attendance[0], updates[0]), null);
  assert.equal(importAttendance(result.state, two, new Set([token]), hr, 'third.xlsx', today).batch.replaced, 0);
  assert.equal(importAttendance(first.state, [{ ...updates[0], remarks: 'Different' }], new Set([token]), hr, 'fourth.xlsx', today).batch.replaced, 0);
});
