import { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchyName } from '../../tenantHierarchy.js';
import { employmentTypeOptions, linkedHrEmployee } from '../../tenantWorkspaceModel.js';
import { canManagePeople } from '../../tenantAccess.js';
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronRight, Clock3, Download, FileSpreadsheet, History, Plus, RefreshCw, Search, Settings2, Upload, X } from 'lucide-react';
import {
  ATTENDANCE_STATUSES, BIOMETRIC_CODES, APPROVER_ROLES, approvePolicy, applicationIssues, applicable, assignEmployeePolicy, employeePolicyAssignment, attendanceChange, hoursSinceImport, attendanceIssues, balanceFor, canSeePerson,
  correctAttendance, dayKey, decideApplication, exportEnvelope, importAttendance, leavePeriod, leaveTypeDraft,
  policiesAt, policyDraft, policyIssues, requestDays, saveCarry, savePolicy, canEditApplication, isMissedLeave, requestApprovalRoles, submitApplication, withdrawApplication,
} from './model.js';
import { downloadFile, MAX_IMPORT_BYTES, parseAttendanceWorkbook } from './excel.js';
import './attendanceLeave.css';

const roleNames = { master: 'Master admin', hr: 'HR Manager', head: 'Department head', gm: 'General Manager', employee: 'Employee' };
const safeName = value => String(value || 'workspace').replace(/[^a-zA-Z0-9_-]/g, '-');
const humanDate = value => value ? new Date(value + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const n = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
function Button({ children, primary, icon: Icon, className = '', ...props }) {
  return <button className={'al-button ' + (primary ? 'al-button--primary ' : '') + className} {...props}>{Icon && <Icon size={16} />}{children}</button>;
}
function Badge({ children }) { return <span className={'al-badge al-badge--' + String(children).toLowerCase().replaceAll(' ', '-')}>{children}</span>; }
function Field({ label, hint, children, ...props }) {
  return <label className="al-field"><span>{label}{props.required && <em> *</em>}</span>{children || <input {...props} onInput={['date', 'datetime-local', 'month'].includes(props.type) ? props.onChange : undefined} />} {hint && <small>{hint}</small>}</label>;
}
function Select({ label, value, onChange, options, hint, ...props }) {
  return <Field label={label} hint={hint}><select aria-label={label} {...props} value={value} onChange={event => onChange(event.target.value)}>{options.map(option => typeof option === 'string' ? <option key={option} value={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>;
}
function Toggle({ label, checked, onChange, hint }) {
  return <label className="al-toggle"><input type="checkbox" checked={!!checked} onChange={event => onChange(event.target.checked)} /><span><strong>{label}</strong>{hint && <small>{hint}</small>}</span></label>;
}
function ErrorBox({ children }) { return children ? <div className="al-alert al-alert--error" role="alert"><AlertCircle size={17} /><div>{children}</div></div> : null; }
function Empty({ title, text, children }) { return <div className="al-empty"><CalendarDays size={25} /><h3>{title}</h3><p>{text}</p>{children}</div>; }
function Dialog({ title, subtitle, children, onClose, wide = false }) {
  const ref = useRef(null), opener = useRef(null);
  useEffect(() => {
    opener.current = document.activeElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('button,input,select,textarea')?.focus();
    const keydown = event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const controls = [...ref.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(node => node.getClientRects().length);
        if (!controls.length) return;
        if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
        else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = old; document.removeEventListener('keydown', keydown); opener.current?.focus?.(); };
  }, []);
  return <div className="al-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section ref={ref} role="dialog" aria-modal="true" aria-label={title} className={'al-dialog ' + (wide ? 'al-dialog--wide' : '')}><header><div><span className="al-eyebrow">ATTENDANCE & LEAVE</span><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="al-icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></header>{children}</section></div>;
}
function Table({ headers, children, empty, minWidth }) {
  return <div className="al-table-wrap" tabIndex={0} aria-label="Scrollable records"><table style={minWidth ? { minWidth } : undefined}><thead><tr>{headers.map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{children || <tr><td colSpan={headers.length}>{empty || 'No records to display.'}</td></tr>}</tbody></table></div>;
}
function Choices({ label, options, values, onChange, hint = 'Nothing selected means all.' }) {
  return <fieldset className="al-choice-group"><legend>{label}</legend><small>{hint}</small><div>{options.length ? options.map(option => <label key={option.value}><input type="checkbox" checked={values.includes(option.value)} onChange={event => onChange(event.target.checked ? [...values, option.value] : values.filter(value => value !== option.value))} />{option.label}</label>) : <span>No options configured yet.</span>}</div></fieldset>;
}
function Footer({ onClose, busy = false, children }) {
  return <footer className="al-dialog-footer"><span>Validates, saves in this browser and downloads JSON.</span><div><Button type="button" onClick={onClose}>Cancel</Button>{children || <Button primary type="submit" disabled={busy} icon={Download}>{busy ? 'Preparing…' : 'Download JSON'}</Button>}</div></footer>;
}

function PolicyEditor({ original, state, setup, people, today, onClose, onSave }) {
  const editingDraft = original?.approvalStatus === 'Draft';
  const [draft, setDraft] = useState(() => editingDraft ? structuredClone(original) : original ? { ...JSON.parse(JSON.stringify(original)), effectiveFrom: today > original.effectiveFrom ? today : '', reason: '' } : policyDraft(today));
  const [step, setStep] = useState(0), [errors, setErrors] = useState([]);
  const steps = ['Identity', 'Coverage & eligibility', 'Leave types', 'Calendar & approval', 'Review'];
  const set = (key, value) => setDraft(current => ({ ...current, [key]: value }));
  const changeType = (index, key, value) => {
    const oldCode = draft.types[index].code;
    set('types', draft.types.map((type, number) => {
      if (number === index) {
        const updated = { ...type, [key]: value };
        if (!updated.paid) updated.sharedQuotaWith = '';
        return updated;
      }
      if (oldCode && type.sharedQuotaWith === oldCode) {
        if (key === 'code') return { ...type, sharedQuotaWith: value };
        if (key === 'paid' && !value) return { ...type, sharedQuotaWith: '' };
      }
      return type;
    }));
  };
  const companyOptions = (setup.entities || []).map(item => ({ value: item.id, label: hierarchyName(setup, item, 'company') }));
  const outletOptions = (setup.outlets || []).map(item => ({ value: item.id, label: hierarchyName(setup, item, 'outlet') }));
  const departmentOptions = [...new Set([...(setup.departments || []).map(item => item.code), ...people.map(person => person.department)].filter(Boolean))].map(code => ({ value: code, label: setup.departments.find(item => item.code === code)?.name || code }));
  const designations = setup.designations || [];
  const designationCodes = [...new Set([...designations.map(item => item.code), ...people.map(person => person.designation), ...(draft.designations || [])].filter(Boolean))];
  const submit = event => {
    event.preventDefault();
    const issues = policyIssues(draft, state.policies);
    if (issues.length) { setErrors(issues); return; }
    const problem = onSave(draft);
    if (problem) setErrors([problem]);
  };
  return <Dialog title={editingDraft ? 'Edit policy draft' : original ? 'Revise leave policy' : 'Create leave policy'} subtitle="A clear rulebook for eligibility, allocation and approval." onClose={onClose} wide><form onSubmit={submit}>
    <nav className="al-stepper" aria-label="Policy sections">{steps.map((label, index) => <button type="button" key={label} aria-current={step === index ? 'step' : undefined} className={step === index ? 'active' : ''} onClick={() => { setStep(index); setErrors([]); }}><span>{index + 1}</span>{label}</button>)}</nav>
    <div className="al-dialog-body"><ErrorBox>{errors.length > 0 && <ul>{errors.map(error => <li key={error}>{error}</li>)}</ul>}</ErrorBox>
      {step === 0 && <div className="al-form-grid">
        <Field label="Policy name" required value={draft.name} onChange={event => set('name', event.target.value)} placeholder="e.g. Hotel operations leave policy" maxLength={120} />
        <Field label="Policy code" required value={draft.code} onChange={event => set('code', event.target.value.toUpperCase())} disabled={!!original} placeholder="e.g. OPS-LEAVE" maxLength={16} />
        <Field label="Effective from" required type="date" value={draft.effectiveFrom} min={editingDraft ? undefined : original?.effectiveFrom} onChange={event => set('effectiveFrom', event.target.value)} />
        <Select label="Status after approval" value={draft.status} onChange={value => set('status', value)} options={['Active', 'Inactive']} />
        <Field label="Description"><textarea value={draft.description} maxLength={2000} onChange={event => set('description', event.target.value)} /></Field>
        <Field label={original && (!editingDraft || original.version > 1) ? 'Reason for revision *' : 'Policy notes'}><textarea value={draft.reason} maxLength={2000} onChange={event => set('reason', event.target.value)} /></Field>
        {original && !editingDraft && <div className="al-note al-wide">Version {original.version} remains unchanged. This creates the next version with a later effective date. Existing requests keep their original policy snapshot.</div>}
      </div>}
      {step === 1 && <div className="al-form-grid">
        <Choices label="Companies" values={draft.companies} options={companyOptions} onChange={value => set('companies', value)} />
        <Choices label="Outlets" values={draft.outlets} options={outletOptions} onChange={value => set('outlets', value)} />
        <Choices label="Departments" values={draft.departments} options={departmentOptions} onChange={value => set('departments', value)} />
        <Choices label="Designations" values={draft.designations || []} options={designationCodes.map(code => ({ value: code, label: designations.find(item => item.code === code)?.name || code }))} onChange={value => set('designations', value)} />
        <Choices label="Employment categories" values={draft.employmentTypes} options={[...employmentTypeOptions(setup, [...draft.employmentTypes, ...people.map(person => person.employmentType)]), 'Unspecified'].map(value => ({ value, label: value }))} onChange={value => set('employmentTypes', value)} />
        <Field label="Minimum service (days)" type="number" min="0" max="3650" value={draft.minServiceDays} onChange={event => set('minServiceDays', event.target.value)} hint="Eligibility starts this many days after joining." />
        <Toggle label="Allow employees on probation" checked={draft.probationEligible} onChange={value => set('probationEligible', value)} />
      </div>}
      {step === 2 && <div className="al-type-list">{draft.types.map((type, index) => <fieldset className="al-type-card" key={index}><legend>Leave type {index + 1} · {type.name || 'New type'}</legend><div className="al-form-grid">
        <Field label={'Type ' + (index + 1) + ' name'} value={type.name} onChange={event => changeType(index, 'name', event.target.value)} />
        <Field label={'Type ' + (index + 1) + ' code'} value={type.code} maxLength={12} onChange={event => changeType(index, 'code', event.target.value.toUpperCase())} />
        <Toggle label="Paid leave" checked={type.paid} onChange={value => changeType(index, 'paid', value)} hint="Unpaid leave has no entitlement balance. This preview does not calculate payroll." />
        <Toggle label="Allow half-day applications" checked={type.halfDay} onChange={value => changeType(index, 'halfDay', value)} />
        {type.paid && <Select label="Entitlement quota" value={type.sharedQuotaWith || ''} disabled={draft.types.some(other => other.sharedQuotaWith && other.sharedQuotaWith === type.code)} onChange={value => changeType(index, 'sharedQuotaWith', value)} options={[{ value: '', label: 'Own quota' }, ...draft.types.filter(other => other !== type && other.paid && other.code && !other.sharedQuotaWith).map(other => ({ value: other.code, label: 'Share with ' + (other.name || other.code) }))]} />}
        {type.sharedQuotaWith ? <p className="al-note">Uses {type.sharedQuotaWith} allocation, negative balance and carry-forward rules.</p> : <>
        <Field label="Annual entitlement (days)" type="number" min="0" max="366" step="0.5" disabled={!type.paid} value={type.annualDays} onChange={event => changeType(index, 'annualDays', event.target.value)} />
        <Select label="Allocation method" value={type.allocation} onChange={value => changeType(index, 'allocation', value)} options={[{ value: 'upfront', label: 'Upfront each leave year' }, { value: 'monthly', label: 'Accrue monthly' }]} />
        {type.allocation === 'monthly' && <Select label="Monthly credit timing" value={type.creditTiming} onChange={value => changeType(index, 'creditTiming', value)} options={[{ value: 'month-start', label: 'Start of month' }, { value: 'month-end', label: 'End of month' }]} />}
        <Toggle label="Prorate allocation" checked={type.prorate} onChange={value => changeType(index, 'prorate', value)} hint="Use eligible calendar days for upfront allocation; eligible portions of a month for monthly credit." />
        </>}
        {[['minDays', 'Minimum days per application', '0.5'], ['maxDays', 'Maximum days per application', '0.5'], ['noticeDays', 'Advance notice (days)', '1'], ['documentAfterDays', 'Require document from (days)', '0.5']].map(([key, label, stepValue]) => <Field key={key} label={label} type="number" min="0" max="366" step={stepValue} value={type[key]} onChange={event => changeType(index, key, event.target.value)} hint={key === 'documentAfterDays' ? '0 means no document requirement. Metadata only in this preview.' : undefined} />)}
        <Toggle label="Reason is required" checked={type.requireReason} onChange={value => changeType(index, 'requireReason', value)} />
        {type.requireReason && <Field label="Reason required above (days)" type="number" required min="0" max="366" step="0.5" value={type.reasonAboveDays ?? 0} onChange={event => changeType(index, 'reasonAboveDays', Number(event.target.value))} hint="Use 0 for every request. Exactly the threshold is optional." />}
        {!type.sharedQuotaWith && <><Toggle label="Allow negative balance" checked={type.allowNegative} onChange={value => changeType(index, 'allowNegative', value)} />
        {type.allowNegative && <Field label="Negative balance limit (days)" type="number" min="0" step="0.5" value={type.negativeLimit} onChange={event => changeType(index, 'negativeLimit', event.target.value)} />}
        <Toggle label="Allow carry-forward" checked={type.carryForward} onChange={value => changeType(index, 'carryForward', value)} hint="HR records an opening carry balance. Previous years are not invented." />
        {type.carryForward && <><Field label="Carry-forward cap (days)" type="number" min="0" max="366" step="0.5" value={type.carryCap} onChange={event => changeType(index, 'carryCap', event.target.value)} /><Field label="Carry expires after (months)" type="number" min="1" max="12" value={type.carryExpiryMonths} onChange={event => changeType(index, 'carryExpiryMonths', event.target.value)} /></>}
        </>}
      </div>{draft.types.length > 1 && <Button type="button" onClick={() => set('types', draft.types.filter((_, number) => number !== index).map(other => other.sharedQuotaWith === type.code ? { ...other, sharedQuotaWith: '' } : other))}>Remove this leave type</Button>}</fieldset>)}<Button type="button" icon={Plus} disabled={draft.types.length >= 12} onClick={() => set('types', [...draft.types, { ...leaveTypeDraft(), code: '', name: '' }])}>Add leave type</Button></div>}
      {step === 3 && <div className="al-form-grid">
        <Select label="Leave year starts in" value={draft.yearStartMonth} onChange={value => set('yearStartMonth', Number(value))} options={Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: new Date(2026, index, 1).toLocaleString('en-IN', { month: 'long' }) }))} />
        <Choices label="Weekly off days" hint="Choose the days this policy treats as weekly offs." values={draft.weeklyOffDays} options={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((label, value) => ({ label, value }))} onChange={value => set('weeklyOffDays', value)} />
        <Toggle label="Count holidays as leave" checked={draft.countHolidays} onChange={value => set('countHolidays', value)} hint="Uses the configured company-setup holiday dates." />
        <Toggle label="Count weekly offs as leave" checked={draft.countWeeklyOffs} onChange={value => set('countWeeklyOffs', value)} />
        <Toggle label="Count non-working days between leave days" checked={draft.sandwich} onChange={value => set('sandwich', value)} hint="Only intervening days inside the selected range are included." />
        <Select label="First approver" value={draft.approvalRoles[0]} onChange={value => set('approvalRoles', [value])} options={APPROVER_ROLES.map(value => ({ value, label: roleNames[value] }))} />
        <Select label="Second approver" value={draft.approvalRoles[1] || ''} onChange={value => set('approvalRoles', value ? [draft.approvalRoles[0], value] : [draft.approvalRoles[0]])} options={[{ value: '', label: 'No second stage' }, ...APPROVER_ROLES.filter(role => role !== draft.approvalRoles[0]).map(value => ({ value, label: roleNames[value] }))]} />
        <div className="al-note al-wide">Approval follows the saved policy version. No real notifications, statutory entitlement or payroll deductions are generated. These are configurable demonstration rules.</div>
      </div>}
      {step === 4 && <><div className="al-review-grid"><div><small>Policy</small><strong>{draft.name || 'Untitled'} · {draft.code}</strong></div><div><small>Effective</small><strong>{humanDate(draft.effectiveFrom)} · {draft.status}</strong></div><div><small>Leave types</small><strong>{draft.types.map(type => type.name || 'Unnamed').join(', ')}</strong></div><div><small>Approval path</small><strong>{draft.approvalRoles.map(role => roleNames[role]).join(' → ')}</strong></div></div><PolicySummary policy={draft} /><p className="al-note">Pending requests reserve balance. Approval converts reserved days to used days; rejection or withdrawal releases them. Existing applications retain their policy version.</p></>}
    </div><footer className="al-dialog-footer"><span>Save the draft for review. Approval makes it eligible on its effective date.</span><div><Button type="button" onClick={onClose}>Cancel</Button>{step > 0 && <Button type="button" icon={ArrowLeft} onClick={() => setStep(step - 1)}>Back</Button>}{step < 4 ? <Button primary type="button" onClick={event => { event.preventDefault(); setErrors([]); setStep(step + 1); }}>Continue<ArrowRight size={15} /></Button> : <Button primary type="submit" icon={Download}>Save draft & download JSON</Button>}</div></footer>
  </form></Dialog>;
}
function PolicySummary({ policy }) {
  return <><div className="al-summary-list"><p><strong>Coverage</strong><span>{policy.companies.length || 'All'} companies · {policy.outlets.length || 'All'} outlets · {policy.departments.length || 'All'} departments · {policy.designations?.join(', ') || 'All designations'}</span></p><p><strong>Eligibility</strong><span>{policy.minServiceDays} service days · Probation {policy.probationEligible ? 'included' : 'excluded'}</span></p><p><strong>Calendar</strong><span>Holidays {policy.countHolidays ? 'counted' : 'excluded'} · Weekly offs {policy.countWeeklyOffs ? 'counted' : 'excluded'} · Intervening non-working days {policy.sandwich ? 'counted' : 'excluded'}</span></p></div><Table headers={['Leave type', 'Entitlement', 'Allocation', 'Application', 'Carry-forward']}>{policy.types.map((type, index) => <tr key={index}><td><strong>{type.name}</strong><small>{type.code} · {type.paid ? 'Paid' : 'Unpaid'}</small></td><td>{type.sharedQuotaWith ? 'Shared with ' + type.sharedQuotaWith : type.paid ? n(type.annualDays) + ' days / year' : 'No balance limit'}</td><td>{type.sharedQuotaWith ? 'Uses shared quota' : type.allocation === 'monthly' ? 'Monthly · ' + type.creditTiming : 'Upfront'}<small>{!type.sharedQuotaWith && (type.prorate ? 'Prorated' : 'Not prorated')}</small></td><td>{type.minDays}–{type.maxDays} days<small>{type.halfDay ? 'Half-day allowed' : 'Full days only'} · {type.noticeDays} days notice</small><small>{type.requireReason ? 'Reason above ' + (type.reasonAboveDays ?? 0) + ' days' : 'Reason optional'}</small></td><td>{type.sharedQuotaWith ? 'Uses shared quota' : type.carryForward ? 'Up to ' + type.carryCap + ' days · ' + type.carryExpiryMonths + ' months' : 'Not allowed'}</td></tr>)}</Table></>;
}
function OverlappingAssignments({ state, people, today, onAssign }) {
  const [date, setDate] = useState(today);
  const [choices, setChoices] = useState({});
  const rows = people.filter(person => !['Exited', 'Inactive', 'Deactivated'].includes(person.status))
    .map(person => ({ person, ...employeePolicyAssignment(state, person, date) }))
    .filter(row => row.matches.length > 1);
  return <section className="al-card"><header><h3>Overlapping policy assignments</h3>
    <Field label="Leave start date" type="date" min={today} value={date} onChange={event => { setDate(event.target.value); setChoices({}); }} /></header>
    <Table headers={['Employee', 'Assigned policy', 'Matching policies', '']} empty="No overlapping assignments for this date.">
      {rows.length ? rows.map(({ person, matches, policy }) => {
        const choice = matches.find(item => item.policyId === choices[person.id]);
        return <tr key={person.id}><td>{person.name}<small>{person.code}</small></td><td>{policy?.name || 'Needs HR review'}</td>
          <td><Select label={'Policy for ' + person.name} value={choice?.policyId || ''} options={[{ value: '', label: 'Select a policy' }, ...matches.map(item => ({ value: item.policyId, label: item.name + ' · ' + item.code }))]} onChange={value => setChoices(current => ({ ...current, [person.id]: value }))} /></td>
          <td><Button disabled={!choice || choice.policyId === policy?.policyId} onClick={() => onAssign(person, date, choice.policyId)}>Assign & download JSON</Button></td></tr>;
      }) : null}
    </Table>
  </section>;
}

function unavailableLeaveTypes(state, employee, from, matches, selfService) {
  if (!employee) return 'Choose an employee first';
  if (!from) return 'Choose a start date first';
  if (matches.length) return selfService ? 'HR must resolve overlapping policies' : 'Choose an applicable policy first';
  const current = policiesAt(state.policies, from);
  if (!current.length) return 'No approved active policy on this date';
  if (current.every(policy => policy.designations?.length && !policy.designations.includes(employee.designation))) {
    return employee.designation ? 'No policy covers designation ' + employee.designation : 'Employee has no assigned designation';
  }
  return 'No eligible policy for this employee on this date';
}

function ApplicationForm({ state: stored, editing, people, actor, mode, holidays, today, onClose, onSave, onReviewPolicies }) {
  const selfService = mode === 'self';
  const state = editing ? { ...stored, requests: stored.requests.filter(row => row.id !== editing.id) } : stored;
  const [values, setValues] = useState(editing ? { employee: editing.employee, policyVersionId: editing.policyVersionId,
    typeCode: editing.typeCode, from: editing.from, to: editing.to, portion: editing.portion, reason: editing.reason, attachment: editing.attachment } : { employee: selfService ? actor.employeeId : '', policyVersionId: '', typeCode: '', from: today, to: today, portion: 'full', reason: '', attachment: null });
  const [errors, setErrors] = useState([]);
  const set = (key, value) => setValues(current => ({ ...current, [key]: value }));
  const employee = people.find(p => p.id === values.employee);
  const { matches: policies, policy: assigned } = employeePolicyAssignment(state, employee, values.from);
  const policy = selfService ? assigned : policies.find(p => p.id === values.policyVersionId) || assigned;
  const types = policy?.types || [];
  const type = types.find(t => t.code === values.typeCode) || types[0];
  const typeOptions = types.length ? types.map(item => ({ value: item.code, label: item.name })) : [{
    value: '', label: policy ? 'Policy has no leave types' : unavailableLeaveTypes(state, employee, values.from, policies, selfService),
  }];
  const effective = { ...values, applicationMode: mode, policyVersionId: policy?.id || '', typeCode: type?.code || '' };
  const missed = isMissedLeave(effective, actor, today, editing);
  const duration = policy ? requestDays(policy, effective, holidays) : { days: 0 };
  const balance = policy && type && employee ? balanceFor(state, policy, type, employee, today, values.from) : null;
  const submit = event => {
    event.preventDefault();
    const issues = applicationIssues(state, effective, employee, policy, actor, today, holidays, editing);
    if (issues.length) { setErrors(issues); return; }
    const problem = onSave(effective, employee, policy); if (problem) setErrors([problem]);
  };
  return <Dialog title={editing ? 'Edit leave request' : selfService ? (actor.role === 'hr' ? 'Apply for my leave' : 'Apply for leave') : 'Apply on behalf of an employee'} subtitle={selfService ? 'Check your available balance before applying.' : 'Choose the employee whose leave balance will be used.'} onClose={onClose}><form onSubmit={submit}><div className="al-dialog-body"><ErrorBox>{errors.length > 0 && <ul>{errors.map(error => <li key={error}>{error}</li>)}</ul>}</ErrorBox><div className="al-form-grid">
    <Select label="Employee" value={values.employee} disabled={selfService} onChange={value => setValues(current => ({ ...current, employee: value, policyVersionId: '', typeCode: '' }))} options={[...(!selfService ? [{ value: '', label: 'Choose an employee' }] : []), ...people.map(p => ({ value: p.id, label: p.name + ' · ' + p.code }))]} />
    {!selfService && <Select label="Leave policy" value={policy?.id || ''} onChange={value => setValues(current => ({ ...current, policyVersionId: value, typeCode: '' }))} options={[{ value: '', label: policies.length ? 'Select an applicable policy' : 'No applicable policy' }, ...policies.map(p => ({ value: p.id, label: p.name + ' · v' + p.version }))]} />}
    <Select label="Leave type" disabled={!type} value={type?.code || ''} onChange={value => set('typeCode', value)} options={typeOptions} />
    <Select label="Duration" value={values.portion} onChange={value => set('portion', value)} options={[{ value: 'full', label: 'Full day(s)' }, ...(type?.halfDay ? [{ value: 'first-half', label: 'First half' }, { value: 'second-half', label: 'Second half' }] : [])]} />
    <Field label="From date" required type="date" min={editing || actor.role === 'employee' ? undefined : today} value={values.from} onChange={event => {
      const from = event.target.value;
      setValues(current => ({ ...current, from, to: !editing && current.to === current.from ? from : current.to }));
    }} />
    <Field label="Until date" required type="date" min={values.from || today} value={values.to} onChange={event => set('to', event.target.value)} />
    <Field label={missed ? 'Reason for late application' : 'Reason'} required={missed || (!!type?.requireReason && duration.days > (type.reasonAboveDays ?? 0))} hint={missed ? 'Explain why you missed applying. HR will review this request.' : type?.requireReason ? 'Required above ' + (type.reasonAboveDays ?? 0) + ' chargeable days.' : 'Optional.'}><textarea required={missed} value={values.reason} maxLength={2000} onChange={event => set('reason', event.target.value)} /></Field>
    <Field label="Supporting document" hint="Optional unless the policy requires it. Only filename, type and size are retained; contents are not stored or uploaded."><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={event => { const file = event.target.files?.[0]; if (file && (file.size > 5 * 1024 * 1024 || !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type))) { event.target.value = ''; set('attachment', null); setErrors(['Choose a PDF, PNG or JPG up to 5 MB.']); } else { set('attachment', file ? { name: file.name, type: file.type, size: file.size } : null); setErrors([]); } }} /></Field>
  </div><div className="al-application-summary"><div><small>Requested</small><strong>{n(duration.days)} {duration.days === 1 ? 'day' : 'days'}</strong></div><div><small>Available now</small><strong>{balance?.available === null ? 'Unpaid' : balance ? n(balance.available) + ' days' : '—'}</strong></div><div><small>Approval</small><strong>{policy && missed ? roleNames.hr : policy?.approvalRoles.map(role => roleNames[role]).join(' → ') || 'Policy required'}</strong></div></div>{employee && !type && <div role="status" className="al-note">{!policies.length ? (canManagePeople(actor.role) ? 'Review the approved policy’s coverage, effective date and minimum service.' : 'No leave policy applies on this start date. Contact HR to check coverage.') : selfService ? 'More than one leave policy matches. Ask HR to resolve your assignment before applying.' : 'Select a policy for this application. To set the employee’s policy, open Leave policies → Overlapping policy assignments.'} {canManagePeople(actor.role) && <Button type="button" onClick={onReviewPolicies}>Review leave policies</Button>}</div>}{values.attachment && <p className="al-note">Document selected: {values.attachment.name}. Actual document delivery is a future integration.</p>}<p className="al-note">Allocation shown is available as of today, not forecast future accrual. Applications are limited to one leave year. These are local preview records.</p></div><Footer onClose={onClose}><Button primary type="submit" icon={Download} disabled={!type}>{editing ? 'Update request & download JSON' : 'Download JSON'}</Button></Footer></form></Dialog>;
}
function LastAttendanceImport({ importedAt, timezone }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const hours = hoursSinceImport(importedAt, now);
  if (hours === null) return <p>No attendance import recorded in this browser yet.</p>;
  return <><p>Last successful local import: {new Date(importedAt).toLocaleString('en-IN', { timeZone: timezone })} ({timezone}) · {hours} {hours === 1 ? 'hour' : 'hours'} ago</p>
    {hours >= 24 && <div role="status" className="al-alert"><AlertCircle size={17} />Attendance upload overdue. At least 24 hours have passed since the last import.</div>}</>;
}

function AttendanceStatus({ row }) {
  const mark = BIOMETRIC_CODES[row.biometricCode];
  return <>
    {row.status ? <Badge>{row.status}</Badge> : '—'}
    {mark && <small>{row.biometricCode}{mark.review && ' · ' + mark.review}</small>}
  </>;
}

const punchLabels = { status: 'Status', biometricCode: 'Biometric code', checkIn: 'IN', checkOut: 'OUT', remarks: 'Remarks' };
function DifferenceValues({ row, fields }) {
  return fields.map(field => <div key={field}><strong>{punchLabels[field]}: </strong>{row[field] || '—'}</div>);
}

function ImportDialog({ people, state, selectedDate, today, timezone, onClose, onSave }) {
  const [mode, setMode] = useState('single');
  const [start, setStart] = useState(selectedDate), [end, setEnd] = useState(selectedDate);
  const [file, setFile] = useState(null), [preview, setPreview] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [confirmed, setConfirmed] = useState(() => new Set()), [skipIssues, setSkipIssues] = useState(false);
  const from = mode === 'single' ? selectedDate : start;
  const to = mode === 'single' ? selectedDate : end;
  const periodError = !from || !to ? 'Choose both dates.' : from > to ? 'The end date must be on or after the start date.' : to > today ? 'Choose dates up to today.' : '';
  const current = preview?.file === file && preview?.from === from && preview?.to === to ? preview : null;
  const busy = !!file && !periodError && !current;
  const rows = current?.rows || [];

  useEffect(() => {
    if (!file || periodError) return;
    let active = true;
    async function read() {
      try {
        if (!/\.xlsx?$/i.test(file.name) || file.size > MAX_IMPORT_BYTES) throw new Error('Choose a biometric .xls or .xlsx export up to 5 MB.');
        const rows = await parseAttendanceWorkbook(await file.arrayBuffer(), people, from, to);
        if (active) setPreview({ file, from, to, rows });
      } catch (problem) {
        if (active) setPreview({ file, from, to, error: problem.message });
      }
    }
    read();
    return () => { active = false; };
  }, [file, people, from, to, periodError]);

  function resetReview() {
    setConfirmed(new Set());
    setSkipIssues(false);
    setSaveError('');
  }
  const validRows = rows.filter(row => !row.issues.length);
  const blockedExits = rows.filter(row => row.biometricCode === 'L' && row.issues.length);
  const flagged = validRows.filter(row => BIOMETRIC_CODES[row.biometricCode]?.review).length;
  const savedRecords = new Map(state.attendance.map(row => [row.employee + '|' + row.date, row]));
  const differences = [];
  let existing = 0;
  for (const incoming of validRows) {
    const saved = savedRecords.get(incoming.employee + '|' + incoming.date);
    if (!saved) continue;
    existing++;
    const change = attendanceChange(saved, incoming);
    if (change) differences.push({ saved, incoming, ...change });
  }
  const toggleChange = token => setConfirmed(previous => {
    const next = new Set(previous);
    if (next.has(token)) next.delete(token);
    else next.add(token);
    return next;
  });
  const errors = rows.filter(row => row.issues.length).length;
  const submit = event => {
    event.preventDefault();
    if (periodError || busy || !validRows.length || (errors && !skipIssues)) return;
    const problem = onSave(skipIssues ? validRows : rows, confirmed, file.name, from, to);
    if (problem) setSaveError(problem);
  };
  return <Dialog title="Import attendance" subtitle={humanDate(from) + (from !== to ? ' – ' + humanDate(to) : '') + ' · ' + timezone + ' · Biometric export'} onClose={onClose} wide>
    <form onSubmit={submit}><div className="al-dialog-body">
      <Select label="Import period" value={mode} onChange={value => { resetReview(); setMode(value); }}
        options={[{ value: 'single', label: 'Single day' }, { value: 'range', label: 'Date range' }]} />
      {mode === 'range' && <div className="al-form-grid">
        <Field label="From date" type="date" max={today} value={start} onChange={event => { resetReview(); setStart(event.target.value); }} />
        <Field label="To date" type="date" min={start} max={today} value={end} onChange={event => { resetReview(); setEnd(event.target.value); }} />
      </div>}
      <ErrorBox>{periodError || current?.error || saveError}</ErrorBox>
      <div className="al-import-pick"><FileSpreadsheet size={30} /><div><strong>Choose the biometric export</strong>
        <p>{mode === 'range' ? 'Only dated punches and marks within the range are previewed. Missing days stay empty.' : 'The selected date is read across report sheets.'} E. Code must match the employee directory.</p>
        <label className="al-button al-button--primary"><Upload size={16} />{busy ? 'Reading workbook…' : 'Choose Excel file'}
          <input className="al-file-input" type="file" accept=".xls,.xlsx" onChange={event => {
            const selected = event.target.files?.[0];
            event.target.value = '';
            if (selected) { resetReview(); setFile(selected); }
          }} /></label></div></div>
      {rows.length > 0 && <><div className="al-import-stats"><span><strong>{rows.length}</strong> rows</span>
        {mode === 'range' && <span><strong>{new Set(rows.map(row => row.date)).size}</strong> dates in preview</span>}
        <span><strong>{errors}</strong> blocked rows</span><span><strong>{existing}</strong> existing employee/date records</span>{flagged > 0 && <span><strong>{flagged}</strong> marked J or X for HR review</span>}<span>{file.name}</span></div>
      {blockedExits.length > 0 && <details open><summary>HR review · {blockedExits.length} blocked L records</summary>
        <p>Check the employee’s last working day before importing again. Blocked rows cannot be saved.</p>
        <ul>{blockedExits.map((row, index) => <li key={index}>{row.employeeCode} · {row.date} · {row.issues.join('; ')}</li>)}</ul>
      </details>}
      {differences.length > 0 && <section><h3>Review {differences.length} changed {differences.length === 1 ? 'record' : 'records'}</h3><p>Select each change HR approves. Unselected records keep their saved values.</p>
    <Table headers={['Employee code', 'Date', 'Saved', 'Incoming file', 'HR decision']}>{differences.map(({ saved, incoming, fields, token }) =>
      <tr key={token}><td>{incoming.employeeCode}</td><td>{incoming.date}</td><td><DifferenceValues row={saved} fields={fields} /></td><td><DifferenceValues row={incoming} fields={fields} /></td>
      <td><Toggle label={`Use new values for ${incoming.employeeCode}${mode === 'range' ? ' on ' + incoming.date : ''}`} checked={confirmed.has(token)} onChange={() => toggleChange(token)} /></td></tr>)}</Table></section>}
    {flagged > 0 && <p className="al-note">J and X record presence without assuming hours. After import, select the date and open View exceptions to review them.</p>}
    <Table headers={['Excel row', 'Employee', 'Date', 'Status', 'Check-in / out', 'Validation']} minWidth={760}>
      {rows.slice(0, 100).map((row, index) => <tr key={index}>
        <td>{row.sheetName} {row.rowNumber}</td><td>{row.employeeCode || '—'}</td><td>{row.date}</td>
        <td><AttendanceStatus row={row} /></td><td>{row.checkIn || '—'}<small>{row.checkOut || '—'}</small></td>
        <td>{row.issues.length ? <span className="al-text-error">{row.issues.join('; ')}</span>
          : BIOMETRIC_CODES[row.biometricCode]?.review ? <Badge>HR review</Badge> : <Badge>Valid</Badge>}</td>
      </tr>)}
    </Table>
    {rows.length > 100 && <p>Showing the first 100 rows. All {rows.length} rows are validated.</p>}
    {errors > 0 && validRows.length > 0 && rows.some(row => row.sheetName) && <Toggle label={`Skip ${errors} blocked rows and import ${validRows.length} valid rows`} checked={skipIssues} onChange={setSkipIssues} />}
    <p className="al-note">Blank days are ignored. Unknown or conflicting marks, incomplete unmarked punches and overnight pairs stay out of the import.</p></>}</div>
    <Footer onClose={onClose}><Button primary type="submit" icon={Download} disabled={!!periodError || busy || !validRows.length || (errors > 0 && !skipIssues)}>Download JSON</Button></Footer></form></Dialog>;
}

export function AttendanceLeaveWorkspace({ client, setup, people: sourcePeople, session, store, view = 'attendance', companyIds = null, initialApply = false }) {
  const { state, commit } = store;
  const today = dayKey(client.timezone);
  const people = (sourcePeople.length ? sourcePeople : state.directory || []).map(person => ({ ...person, id: String(person.id), employmentType: person.employmentType || 'Unspecified' }));
  const manager = session.role === 'hr' ? linkedHrEmployee(client.workspaceData, sourcePeople) : undefined;
  const actor = { role: session.role, employeeId: String((session.role === 'hr' ? manager?.id : session.employeeId) || ''), department: session.department || '', name: session.role === 'employee' ? people.find(p => p.id === String(session.employeeId))?.name || 'Employee preview' : session.role === 'hr' ? manager?.name || 'HR Manager' : roleNames[session.role] };
  const [tab, setTab] = useState(view === 'approvals' ? 'approvals' : 'requests'), [date, setDate] = useState(today);
  const [query, setQuery] = useState(''), [outlet, setOutlet] = useState('all'), [department, setDepartment] = useState('all'), [status, setStatus] = useState('all');
  const [modal, setModal] = useState(null), [notice, setNotice] = useState(''), [error, setError] = useState(''), [lastExport, setLastExport] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(today.slice(0, 7));
  const inScope = person => canSeePerson(actor, person) && (!companyIds || companyIds.includes(person.entity));
  const scopedPeople = people.filter(inScope);
  const visiblePeople = scopedPeople.filter(person => (outlet === 'all' || person.outlet === outlet) && (department === 'all' || person.department === department) && (person.name + ' ' + person.code).toLowerCase().includes(query.toLowerCase()));
  const visibleIds = new Set(visiblePeople.map(person => person.id));
  const scopedIds = new Set(scopedPeople.map(person => person.id));
  const rows = state.attendance.filter(row => row.date === date && visibleIds.has(row.employee) && (status === 'all' || row.status === status));
  const exceptions = attendanceIssues(state, people, date).filter(row => visibleIds.has(row.employee));
  const requests = state.requests.filter(row => visibleIds.has(row.employee) && (status === 'all' || row.status === status));
  const personName = employeeId => people.find(person => person.id === employeeId)?.name || 'Employee unavailable';
  const policies = policiesAt(state.policies, today);
  const isHR = canManagePeople(actor.role), reviewer = isHR || ['head', 'gm'].includes(actor.role);
  const close = () => setModal(null);
  const notify = message => { setNotice(message); setError(''); };
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 6500); return () => clearTimeout(timer); }, [notice]);
  const exportData = (operation, payload, nextState = state) => {
    const envelope = exportEnvelope(nextState, operation, payload, { groupName: client.name, timezone: client.timezone, actor: actor.name, role: actor.role });
    setLastExport(envelope);
    downloadFile(safeName(client.code) + '-' + operation + '-' + today + '.json', JSON.stringify(envelope, null, 2));
  };
  const apply = (operation, create) => {
    setError('');
    try {
      const result = create();
      const directory = people.map(({ id, code, name, entity, outlet, outletName, department, designation, joined, leavingDate, status, employmentType }) => ({ id, code, name, entity, outlet, outletName, department, designation, joined, leavingDate, status, employmentType }));
      const next = { ...result.state, directory };
      commit(next);
      setModal(null);
      try { exportData(operation, result.assignment || result.policy || result.request || result.adjustment || result.row || { batch: result.batch, records: result.changed, skippedEmployeeCodes: result.skipped }, next); notify('Saved in this browser. JSON download prepared.'); }
      catch { setError('Your records were saved locally, but the download failed. Use Download last JSON to retry without creating duplicate records.'); }
      return '';
    } catch (problem) { return problem.message; }
  };
  const openApply = mode => {
    if (mode === 'self' && actor.role === 'hr' && !manager) {
      return notify('Ask Master admin to link your active employee record in Company setup → Users & roles.');
    }
    if (mode === 'self' && !people.some(person => person.id === actor.employeeId)) return notify('Ask HR to check your employee record before applying.');
    if (mode === 'behalf' && !scopedPeople.length) return notify('Add or import employees in Company setup before applying for leave.');
    setModal({ type: 'apply', mode });
  };
  useEffect(() => { if (initialApply) openApply(actor.role === 'master' ? 'behalf' : 'self'); }, []);
  const balanceRows = visiblePeople.flatMap(employee => policies.filter(policy => applicable(policy, employee)).flatMap(policy => policy.types.filter(type => !type.sharedQuotaWith).map(type => ({ employee, policy, type, balance: balanceFor(state, policy, type, employee, today) }))));
  const visibleVersions = state.policies.filter(policy => isHR || policy.approvalStatus !== 'Draft');
  const latestPolicies = new Map();
  for (const policy of visibleVersions) {
    if ((latestPolicies.get(policy.policyId)?.version || 0) < policy.version) latestPolicies.set(policy.policyId, policy);
  }
  const nav = [['requests', 'Requests'], ['balances', 'Balances'], ['calendar', 'Calendar'], ...(reviewer ? [['policies', 'Leave policies'], ['approvals', 'Approvals']] : [])];
  const outletFilterOptions = [...new Set(scopedPeople.map(person => person.outlet).filter(Boolean))].map(value => {
    const record = setup.outlets.find(item => item.id === value);
    return { value, label: record ? hierarchyName(setup, record, 'outlet') : scopedPeople.find(person => person.outlet === value)?.outletName || value };
  });
  const filters = <div className="al-filters"><label className="al-search"><Search size={16} /><input aria-label="Search attendance and leave employees" placeholder="Search name or employee code" value={query} onChange={event => setQuery(event.target.value)} /></label><Select label="Outlet" value={outlet} onChange={setOutlet} options={[{ value: 'all', label: 'All outlets' }, ...outletFilterOptions]} /><Select label="Department" value={department} onChange={setDepartment} options={[{ value: 'all', label: 'All departments' }, ...[...new Set(scopedPeople.map(p => p.department).filter(Boolean))].map(value => ({ value, label: setup.departments.find(item => item.code === value)?.name || value }))]} />{(view === 'attendance' || ['requests', 'approvals'].includes(tab)) && <Select label="Status" value={status} onChange={setStatus} options={[{ value: 'all', label: 'All statuses' }, ...(view === 'attendance' ? ATTENDANCE_STATUSES : ['Pending', 'Approved', 'Rejected', 'Withdrawn'])]} />}</div>;
  const requestTable = list => <Table headers={['Employee', 'Leave', 'Dates', 'Days', 'Status', '']} minWidth={680}>{list.length ? list.map(row => <tr key={row.id}><td><strong>{personName(row.employee)}</strong><small>{row.employeeCode}</small></td><td>{row.typeName}{row.missedLeave && <small>Missed leave</small>}<small>Policy v{row.policyVersion}</small></td><td>{humanDate(row.from)}<small>to {humanDate(row.to)}</small></td><td>{n(row.days)}<small>{row.portion !== 'full' ? row.portion.replace('-', ' ') : 'Full day(s)'}</small></td><td><Badge>{row.status}</Badge>{row.status === 'Pending' && <small>Awaiting {roleNames[requestApprovalRoles(row)[row.stage]]}</small>}</td><td><Button onClick={() => setModal({ type: 'request', id: row.id })}>View<ChevronRight size={14} /></Button></td></tr>) : null}</Table>;
  return <section className="al-module">
    <header className="al-module-head"><div><span className="al-eyebrow">{view === 'attendance' ? 'DAILY OPERATIONS' : 'TIME AWAY, WELL MANAGED'}</span><h2>{view === 'attendance' ? 'Attendance, in focus.' : view === 'approvals' ? 'Leave approvals.' : 'Make room for time off.'}</h2><p>{view === 'attendance' ? 'Select an attendance date to import and review its records.' : 'Clear policies, considered requests and a shared view of availability.'}</p></div><span className="al-preview-label">Browser preview · {client.timezone}</span></header>
    {store.error && <ErrorBox>{store.error}</ErrorBox>}<ErrorBox>{error}</ErrorBox>{!sourcePeople.length && people.length > 0 && <p className="al-note">Using the last saved directory snapshot for this group. Refresh the employee directory before real operational use.</p>}
    {view === 'attendance' ? <>
      <div className="al-toolbar"><Field label="Attendance date" type="date" value={date} onChange={event => setDate(event.target.value)} /><div className="al-actions">{isHR && <><Button icon={RefreshCw} onClick={() => notify('Attendance sync isn’t connected yet. Upload the biometric export for the selected attendance date.')}>Sync today’s attendance</Button><Button primary icon={Upload} disabled={!store.writable || !date || date > today} onClick={() => setModal({ type: 'import' })}>Import attendance</Button></>}</div></div>
      <div className="al-stats">{[['Present', state.attendance.filter(row => row.date === date && scopedIds.has(row.employee) && row.status === 'Present').length], ['Absent', state.attendance.filter(row => row.date === date && scopedIds.has(row.employee) && row.status === 'Absent').length], ['On leave', state.attendance.filter(row => row.date === date && scopedIds.has(row.employee) && row.status === 'On leave').length], ['Needs review', exceptions.length]].map(([label, count]) => <article key={label}><span>{label}</span><strong>{count}</strong><small>{humanDate(date)}</small></article>)}</div>
      <div className="al-card"><header><div><h3>Attendance register</h3><LastAttendanceImport importedAt={state.imports.at(-1)?.importedAt} timezone={client.timezone} /></div><Button icon={AlertCircle} onClick={() => setModal({ type: 'exceptions' })}>View exceptions<Badge>{exceptions.length}</Badge></Button></header>{filters}{!scopedPeople.length ? <Empty title="Your employee directory comes first" text="Add or import employees in Company setup. Attendance matches their existing employee codes." /> : <Table headers={['Employee', 'Status', 'Check-in', 'Check-out', 'Elapsed hours', '']} minWidth={720}>{rows.length ? rows.map(row => <tr key={row.id}><td><strong>{personName(row.employee)}</strong><small>{row.employeeCode}</small></td><td><AttendanceStatus row={row} /></td><td>{row.checkIn?.replace('T', ' ') || '—'}</td><td>{row.checkOut?.replace('T', ' ') || '—'}</td><td>{row.hours === null ? 'Not supplied' : n(row.hours)}</td><td><Button onClick={() => setModal({ type: 'attendance', id: row.id })}>View</Button></td></tr>) : null}</Table>}</div>
      <p className="al-footnote">A missing row does not imply absence. Status-only records are supported. No attendance-device connection, break deduction, overtime or payroll calculation is implied.</p>
    </> : <>
      <div className="al-toolbar"><nav className="al-tabs" aria-label="Leave views">{nav.map(([key, label]) => <button key={key} className={tab === key ? 'active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); setStatus('all'); }}>{label}</button>)}</nav><div className="al-actions">{actor.role === 'hr' && <Button icon={Settings2} disabled={!store.writable} onClick={() => setModal({ type: 'policy' })}>Create leave policy</Button>}{['hr', 'employee'].includes(actor.role) && <Button primary icon={Plus} disabled={!store.writable} onClick={() => openApply('self')}>{actor.role === 'hr' ? 'Apply for my leave' : 'Apply for leave'}</Button>}
        {isHR && <Button icon={Plus} disabled={!store.writable} onClick={() => openApply('behalf')}>Apply on behalf of an employee</Button>}</div></div>
      {tab !== 'policies' && filters}
      {tab === 'requests' && <div className="al-card"><header><div><h3>Leave requests</h3><p>Applications, decisions and policy versions stay together.</p></div><Badge>{requests.filter(row => row.status === 'Pending').length + ' pending'}</Badge></header>{requestTable(requests)}</div>}
      {tab === 'approvals' && <div className="al-card"><header><div><h3>Approval inbox</h3><p>Reviewing as {actor.name}. HR reviews missed leave. Other requests follow their policy.</p></div></header>{requestTable(requests.filter(row => row.status !== 'Pending' || requestApprovalRoles(row)[row.stage] === actor.role))}</div>}
      {tab === 'balances' && <div className="al-card"><header><div><h3>Leave balances</h3><p>As of {humanDate(today)}. Pending requests reserve days; unpaid leave has no balance limit.</p></div>{isHR && <Button icon={Plus} onClick={() => setModal({ type: 'carry' })}>Record opening carry</Button>}</header><Table headers={['Employee', 'Policy / type', 'Allocated', 'Carry', 'Used', 'Pending', 'Available']} minWidth={800}>{balanceRows.length ? balanceRows.map(({ employee, policy, type, balance }) => <tr key={employee.id + policy.id + type.code}><td><strong>{employee.name}</strong><small>{employee.code}</small></td><td>{policy.types.filter(item => item.code === type.code || item.sharedQuotaWith === type.code).map(item => item.name).join(' / ')}<small>{policy.name} · v{policy.version}</small></td><td>{balance.allocated === null ? '—' : n(balance.allocated)}</td><td>{n(balance.carry)}</td><td>{n(balance.used)}</td><td>{n(balance.pending)}</td><td><strong>{balance.available === null ? 'Unpaid' : n(balance.available)}</strong></td></tr>) : null}</Table><p className="al-note">Carry is zero until HR records a previous-year opening amount. Expiry and caps follow the policy. Allocations use the configured leave year, effective date, service eligibility and accrual rules.</p></div>}
      {tab === 'calendar' && <div className="al-card"><header><div><h3>Team leave calendar</h3><p>Approved and pending requests in your selected scope.</p></div><Field label="Calendar month" type="month" value={calendarMonth} onChange={event => setCalendarMonth(event.target.value)} /></header><div className="al-calendar-list">{state.requests.filter(row => visibleIds.has(row.employee) && ['Pending', 'Approved'].includes(row.status) && row.from.slice(0, 7) <= calendarMonth && row.to.slice(0, 7) >= calendarMonth).sort((a, b) => a.from.localeCompare(b.from)).map(row => <button key={row.id} onClick={() => setModal({ type: 'request', id: row.id })}><span className="al-date-tile"><strong>{row.from.slice(8)}</strong><small>{new Date(row.from + 'T12:00:00').toLocaleString('en-IN', { month: 'short' })}</small></span><span><strong>{personName(row.employee)}</strong><small>{row.typeName} · {humanDate(row.from)} – {humanDate(row.to)}</small></span><Badge>{row.status}</Badge></button>)}{!state.requests.some(row => visibleIds.has(row.employee) && ['Pending', 'Approved'].includes(row.status) && row.from.slice(0, 7) <= calendarMonth && row.to.slice(0, 7) >= calendarMonth) && <Empty title="No time off this month" text="Applications will appear here after they are saved." />}</div></div>}
      {tab === 'policies' && <><section className="wf-surface">
        <header><div><h2>Leave policies</h2><p>Review coverage, leave quotas and approval status.</p></div></header>
        <Table headers={['Policy', 'Designations', 'Leave types', 'Effective from', 'Status', 'Actions']} minWidth={760} empty="No policies to display.">
          {latestPolicies.size ? [...latestPolicies.values()].map(policy => <tr key={policy.id}>
            <td><strong>{policy.name}</strong><small>{policy.code} · v{policy.version}</small></td>
            <td>{policy.designations?.join(', ') || 'All designations'}</td>
            <td>{policy.types.map(type => type.code).join(', ')}</td><td>{humanDate(policy.effectiveFrom)}</td>
            <td><Badge>{policy.approvalStatus || 'Approved'}</Badge><small>{policy.approvalStatus === 'Draft' ? 'Awaiting review' : policy.status}</small></td>
            <td><div className="al-actions"><Button onClick={() => setModal({ type: 'policy-details', id: policy.policyId })}>{actor.role === 'master' && policy.approvalStatus === 'Draft' ? 'Review for approval' : 'Review & history'}</Button>
              {actor.role === 'hr' && <Button onClick={() => setModal({ type: 'policy', original: policy })}>{policy.approvalStatus === 'Draft' ? 'Edit draft' : 'Revise policy'}</Button>}
            </div></td></tr>) : null}
        </Table>
      </section>
      {isHR && <OverlappingAssignments state={state} people={scopedPeople} today={today} onAssign={(person, date, policyId) => {
        const problem = apply('employee-leave-policy-assigned', () => assignEmployeePolicy(state, person, date, policyId, actor));
        if (problem) setError(problem);
      }} />}
      </>}
    </>}
    <div className="al-storage-footer"><span><CheckCircle2 size={14} />Saved records stay in this browser · {state.revision} changes</span><div>{lastExport && <Button icon={Download} onClick={() => { try { downloadFile(safeName(client.code) + '-last-operation.json', JSON.stringify(lastExport, null, 2)); notify('Last JSON download prepared.'); } catch (problem) { setError(problem.message); } }}>Download last JSON</Button>}{isHR && <Button icon={Download} onClick={() => { try { exportData('workspace-snapshot', state); notify('Workspace JSON download prepared.'); } catch (problem) { setError(problem.message); } }}>Download JSON</Button>}</div></div>
    {modal?.type === 'import' && <ImportDialog people={scopedPeople} state={state} selectedDate={date} today={today} timezone={client.timezone} onClose={close} onSave={(rows, confirmed, name, from, to) => apply('attendance-import', () => importAttendance(state, rows, confirmed, actor, name, from, to))} />}
    {modal?.type === 'policy' && <PolicyEditor original={modal.original} state={state} setup={setup} people={people} today={today} onClose={close} onSave={draft => {
      const problem = apply('leave-policy-draft', () => savePolicy(state, draft, actor));
      if (!problem) setTab('policies');
      return problem;
    }} />}
    {modal?.type === 'apply' && <ApplicationForm editing={modal.editing} onReviewPolicies={() => { close(); setTab('policies'); }} state={state} mode={modal.mode} people={modal.mode === 'self' ? people.filter(person => person.id === actor.employeeId) : scopedPeople} actor={actor} holidays={setup.holidays || []} today={today} onClose={close} onSave={(values, employee, policy) => apply(modal.editing ? 'leave-application-updated' : 'leave-application', () => submitApplication(state, values, employee, policy, actor, today, setup.holidays || [], modal.editing))} />}
    {modal?.type === 'request' && <RequestDetails onEdit={request => setModal({ type: 'apply', mode: 'self', editing: request })} request={state.requests.find(row => row.id === modal.id)} people={people} actor={actor} onClose={close} onAction={(action, reason) => apply('leave-' + action.toLowerCase(), () => action === 'Withdrawn' ? withdrawApplication(state, modal.id, reason, actor, people) : decideApplication(state, modal.id, action, reason, actor, people))} />}
    {modal?.type === 'policy-details' && <Dialog title="Policy details & history" onClose={close} wide><div className="al-dialog-body">{visibleVersions.filter(policy => policy.policyId === modal.id).sort((a, b) => b.version - a.version).map(policy => <details className="al-history-version" key={policy.id} open={policy.version === Math.max(...visibleVersions.filter(p => p.policyId === modal.id).map(p => p.version))}><summary>{policy.name} · v{policy.version} · {humanDate(policy.effectiveFrom)} · {policy.approvalStatus || 'Approved'} · {policy.status}</summary><PolicySummary policy={policy} /><p>Employment types: {policy.employmentTypes.join(', ') || 'All'}. Leave request approvers: {policy.approvalRoles.map(role => roleNames[role]).join(' → ')}.</p>{policy.description && <p>{policy.description}</p>}<p>Recorded by {policy.createdBy} · {new Date(policy.createdAt).toLocaleString()}</p><p>{policy.reason || 'Initial version'}</p>
      {actor.role === 'master' && policy.approvalStatus === 'Draft' && <p>For changes, contact {policy.editedBy || 'the HR Manager'} and review the draft again after HR saves it.</p>}
      {policy.approvedBy && <p>Approved by {policy.approvedBy} · {new Date(policy.approvedAt).toLocaleString()}</p>}
      {isHR && policy.approvalStatus === 'Draft' && <div className="al-actions">{actor.role !== 'master' || policy.editorRole !== 'hr'
        ? <p>{policy.editorRole === 'hr' ? 'Awaiting Master admin review.' : 'HR Manager must review and save this draft before approval.'}</p>
        : <Button primary icon={Check} onClick={() => { const problem = apply('leave-policy-approved', () => approvePolicy(state, policy.id, actor)); if (problem) setError(problem); }}>Approve policy & download JSON</Button>}</div>}
      </details>)}</div></Dialog>}
    {modal?.type === 'exceptions' && <Dialog title="Attendance exceptions" subtitle="Records requiring a decision—not automatically changed." onClose={close} wide><div className="al-dialog-body"><p className="al-note">Review J and X entries, attendance during approved leave, unavailable employees and conflicting times. Imported spreadsheet errors are handled separately before saving.</p>{exceptions.length ? <Table headers={['Employee', 'Date', 'Issue', '']}>{exceptions.map((row, index) => <tr key={row.id + index}><td>{personName(row.employee)}</td><td>{humanDate(row.date)}</td><td>{row.issue}</td><td><Button onClick={() => setModal({ type: 'attendance', id: row.id })}>Review</Button></td></tr>)}</Table> : <Empty title="No exceptions in this view" text="There are no unresolved issues for the selected day and employee filters." />}</div></Dialog>}
    {modal?.type === 'attendance' && <AttendanceDetails row={state.attendance.find(row => row.id === modal.id)} person={people.find(p => p.id === state.attendance.find(row => row.id === modal.id)?.employee)} actor={actor} onClose={close} onSave={(values, reason) => apply('attendance-correction', () => correctAttendance(state, modal.id, values, reason, actor))} />}
    {modal?.type === 'carry' && <CarryForm people={scopedPeople} policies={policies} onClose={close} onSave={values => apply('opening-carry', () => saveCarry(state, values, actor, people, today))} />}
    {notice && <div className="al-toast" role="status"><CheckCircle2 size={17} /><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={16} /></button></div>}
  </section>;
}

function RequestDetails({ request, people, actor, onClose, onAction, onEdit }) {
  const [reason, setReason] = useState(''), [error, setError] = useState(''), [action, setAction] = useState(() => actor.role !== 'employee' && requestApprovalRoles(request)[request?.stage] === actor.role ? 'Approved' : 'Withdrawn');
  if (!request) return null;
  const canDecide = actor.role !== 'employee' && request.status === 'Pending' && requestApprovalRoles(request)[request.stage] === actor.role;
  const canWithdraw = request.status === 'Pending' && (canManagePeople(actor.role) || actor.role === 'employee');
  return <Dialog title="Leave application" subtitle={people.find(p => p.id === request.employee)?.name + ' · ' + request.employeeCode} onClose={onClose}><form onSubmit={event => { event.preventDefault(); const problem = onAction(action, reason); if (problem) setError(problem); }}><div className="al-dialog-body"><ErrorBox>{error}</ErrorBox><div className="al-review-grid"><div><small>Leave</small><strong>{request.typeName} · {n(request.days)} days</strong></div><div><small>Status</small><Badge>{request.status}</Badge></div><div><small>From</small><strong>{humanDate(request.from)}</strong></div><div><small>Until</small><strong>{humanDate(request.to)}</strong></div></div>{canEditApplication(request, actor) && <Button type="button" onClick={() => onEdit(request)}>Edit request</Button>}<p className="al-note">{request.missedLeave && <strong>Reason for late application: </strong>}{request.reason || 'No reason supplied.'}</p><p>Policy: {request.policySnapshot.name} · v{request.policyVersion}. {request.status === 'Pending' ? 'Waiting for ' + roleNames[requestApprovalRoles(request)[request.stage]] + '.' : ''}</p>{request.attachment && <p>Document metadata: {request.attachment.name}. Document contents were not retained.</p>}<div className="al-event-list"><article><strong>Application submitted</strong><small>{request.requestedBy} · {new Date(request.createdAt).toLocaleString()}</small></article>{request.updatedAt && <article><strong>Application updated</strong><small>{request.updatedBy} · {new Date(request.updatedAt).toLocaleString()}</small></article>}{request.decisions.map((decision, index) => <article key={index}><strong>{decision.decision} · {roleNames[decision.role]}</strong><p>{decision.reason}</p><small>{decision.actor} · {new Date(decision.at).toLocaleString()}</small></article>)}{request.status === 'Withdrawn' && <article><strong>Withdrawn</strong><p>{request.withdrawalReason}</p><small>{request.withdrawnBy}</small></article>}</div>{(canDecide || canWithdraw) && <><Select label="Action" value={action} onChange={setAction} options={[...(canDecide ? ['Approved', 'Rejected'] : []), ...(canWithdraw ? ['Withdrawn'] : [])]} /><Field label="Decision / withdrawal reason" required><textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={2000} required /></Field></>}</div>{(canDecide || canWithdraw) && <Footer onClose={onClose} />}</form></Dialog>;
}
function AttendanceDetails({ row, person, actor, onClose, onSave }) {
  const [values, setValues] = useState({ status: row?.status || 'Present', checkIn: row?.checkIn || '', checkOut: row?.checkOut || '', remarks: row?.remarks || '' });
  const [reason, setReason] = useState(''), [error, setError] = useState('');
  if (!row) return null;
  const set = (key, value) => setValues(current => ({ ...current, [key]: value }));
  return <Dialog title="Attendance record" subtitle={(person?.name || row.employeeCode) + ' · ' + humanDate(row.date)} onClose={onClose}><form onSubmit={event => { event.preventDefault(); const problem = onSave(values, reason); if (problem) setError(problem); }}><div className="al-dialog-body"><ErrorBox>{error}</ErrorBox>{row.biometricCode && <p className="al-note"><AttendanceStatus row={row} />{BIOMETRIC_CODES[row.biometricCode]?.review && row.source === 'Excel import' && actor.role === 'hr' && ' Check the record, enter a correction reason and save to confirm or correct it.'}</p>}<div className="al-form-grid"><Select label="Attendance status" disabled={actor.role !== 'hr'} value={values.status} onChange={value => set('status', value)} options={ATTENDANCE_STATUSES} /><p>Source: {row.source}</p><Field label="Check-in date & time" type="datetime-local" disabled={actor.role !== 'hr'} value={values.checkIn} onChange={event => set('checkIn', event.target.value)} /><Field label="Check-out date & time" type="datetime-local" disabled={actor.role !== 'hr'} value={values.checkOut} onChange={event => set('checkOut', event.target.value)} /><Field label="Remarks"><textarea disabled={actor.role !== 'hr'} value={values.remarks} onChange={event => set('remarks', event.target.value)} maxLength={1000} /></Field>{actor.role === 'hr' && <Field label="Correction reason" required><textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={2000} required /></Field>}</div><h3>Record history</h3><div className="al-event-list"><article><strong>Recorded</strong><small>{row.source} · {row.date}</small></article>{(row.corrections || []).map((change, index) => <article key={index}><strong>{change.reason}</strong><p>Previous status: {change.before.status}{change.before.biometricCode && ' (' + change.before.biometricCode + ')'} · {change.before.checkIn || '—'} to {change.before.checkOut || '—'}</p><small>{change.actor} · {new Date(change.at).toLocaleString()}</small></article>)}</div></div>{actor.role === 'hr' && <Footer onClose={onClose} />}</form></Dialog>;
}
export function CarryForm({ people, policies, onClose, onSave }) {
  const [values, setValues] = useState({ employee: people[0]?.id || '', policyVersionId: '', typeCode: '', carryDays: '', reason: '' });
  const [error, setError] = useState('');
  const employee = people.find(p => p.id === values.employee);
  const ownsCarry = type => !type.sharedQuotaWith && type.carryForward;
  const choices = policies.filter(p => applicable(p, employee) && p.types.some(ownsCarry));
  const policy = choices.find(p => p.id === values.policyVersionId) || choices[0];
  const types = policy?.types.filter(ownsCarry) || [];
  const type = types.find(t => t.code === values.typeCode) || types[0];
  function change(patch) {
    setError('');
    setValues(current => ({ ...current, ...patch }));
  }
  function submit(event) {
    event.preventDefault();
    if (!type) return;
    const problem = onSave({ ...values, policyVersionId: policy.id, typeCode: type.code });
    if (problem) setError(problem);
  }
  return <Dialog title="Record opening carry balance" subtitle="Enter an agreed previous-year balance, once per employee/type/year." onClose={onClose}>
    <form onSubmit={submit}>
      <div className="al-dialog-body">
        <ErrorBox>{error}</ErrorBox>
        <div className="al-form-grid">
          <Select label="Employee" value={values.employee}
            onChange={employee => change({ employee, policyVersionId: '', typeCode: '', carryDays: '', reason: '' })}
            options={people.map(p => ({ value: p.id, label: p.name + ' · ' + p.code }))} />
          <Select label="Policy" value={policy?.id || ''} disabled={!policy}
            onChange={policyVersionId => change({ policyVersionId, typeCode: '', carryDays: '' })}
            options={choices.length ? choices.map(p => ({ value: p.id, label: p.name })) : [{ value: '', label: 'No carry-forward policy' }]} />
          <Select label="Leave type" value={type?.code || ''} disabled={!type}
            onChange={typeCode => change({ typeCode, carryDays: '' })}
            options={types.map(t => ({ value: t.code, label: t.name }))} />
          <Field label="Opening carry days" type="number" required min="0" max={type?.carryCap || 0} step="0.5"
            disabled={!type} value={values.carryDays} onChange={event => change({ carryDays: event.target.value })} />
          <Field label="Reason / source" required>
            <textarea required disabled={!type} maxLength={2000} value={values.reason} onChange={event => change({ reason: event.target.value })} />
          </Field>
        </div>
        <p className="al-note">{type ? 'The policy cap and expiry apply. No historical balance is fetched or assumed. This does not alter earlier applications.'
          : 'Select an employee covered by an approved policy with carry-forward enabled.'}</p>
      </div>
      <Footer onClose={onClose}><Button primary type="submit" disabled={!type} icon={Download}>Download JSON</Button></Footer>
    </form>
  </Dialog>;
}
