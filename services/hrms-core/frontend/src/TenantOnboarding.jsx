import { useEffect, useMemo, useRef, useState } from 'react';
import { createSetupExport, downloadSetupExport } from './tenantSetupExport.js';
import { apiSettings, saveToken, savedToken, wizardStepFor } from './hrmsApi.js';
import { emptyServerSetup, fetchServerSetup, saveToServer, serverMode } from './serverSetup.js';
import { ServerErrors, ServerSetupGate } from './ServerSetupGate.jsx';
import { BackendSetupPanel } from './BackendSetupPanel.jsx';
import { parseCsvRecords, serializeCsvRecords, validateEmployeeCsv } from './tenantImport.js';
import { addEmployeeRecords } from './employeeOnboarding.js';
import { SingleEmployeeDialog } from './SingleEmployeeDialog.jsx';
import { HierarchyTree } from './HierarchyTree.jsx';
import { hierarchyIssues, hierarchyPath, normalizeHierarchy, parentOptions } from './tenantHierarchy.js';
import {
  AlertCircle, ArrowRight, BadgeCheck, Banknote, Building2, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3,
  Download, FileCheck2, FileSpreadsheet, Fingerprint, KeyRound, Landmark,
  Layers3, MapPin, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Settings2,
  ShieldCheck, Sparkles, Trash2, Upload, UserCog, Users, X,
} from 'lucide-react';

const steps = [
  ['Legal entities', 'Group companies and signatories', Building2],
  ['Outlets', 'Operating locations and hierarchy', MapPin],
  ['Registrations', 'Statutory registrations and licences', ShieldCheck],
  ['Bank accounts', 'Salary and statutory payment accounts', Landmark],
  ['Organisation', 'Departments, roles and grades', Layers3],
  ['Numbering', 'Employee code series', Fingerprint],
  ['Time setup', 'Holidays, shifts and weekly offs', CalendarDays],
  ['Users & roles', 'Admin access and data scope', UserCog],
  ['Employees', 'Import CSV or add one person', Users],
  ['Review & go live', 'Resolve blockers and activate', BadgeCheck],
];

const seed = {
  entities: [
    { id: 'slh', code: 'SLH', name: 'Suresh Lakshan Hotels Pvt Ltd', short: 'Suresh Lakshan Hotels', state: 'Tamil Nadu', pan: 'AAQCS2841N', status: 'Active', signatories: [{ name: 'Suresh Kumar', designation: 'Managing Director' }] },
    { id: 'hvpl', code: 'HVPL', name: 'Hotel Vivek Pvt Ltd', short: 'Hotel Vivek', state: 'Tamil Nadu', pan: 'AAECH7712M', status: 'Active', signatories: [{ name: 'R. Prakash', designation: 'Director' }] },
  ],
  outlets: [
    { id: 'hsl', entity: 'slh', code: 'HSL', name: 'Hotel Sri Lakshmi', category: 'Hotel', city: 'Coonoor', inside: '—', status: 'Active' },
    { id: 'rcn', entity: 'slh', code: 'RCN', name: 'Ramachandra Coonoor', category: 'Restaurant', city: 'Coonoor', inside: '—', status: 'Active' },
    { id: 'yaal', entity: 'slh', code: 'YAAL', name: 'Yaal Catering', category: 'Catering', city: 'Ooty', inside: '—', status: 'Active' },
    { id: 'realm', entity: 'slh', code: 'REALM', name: 'The Realm Coonoor', category: 'Restaurant', city: 'Coonoor', inside: '—', status: 'Active' },
    { id: 'slc', entity: 'slh', code: 'SLC', name: 'Sri Lakshmi Café', category: 'Café', city: 'Coonoor', inside: 'Hotel Sri Lakshmi', status: 'Active' },
    { id: 'vivek', entity: 'hvpl', code: 'VIVEK', name: 'Hotel Vivek', category: 'Hotel', city: 'Ooty', inside: '—', status: 'Active' },
    { id: 'hop', entity: 'hvpl', code: 'HOP', name: 'Hopscotch', category: 'Bar and restaurant', city: 'Ooty', inside: 'Hotel Vivek', status: 'Active' },
  ],
  registrations: [
    { id: 1, entity: 'slh', type: 'PF (EPFO)', scope: 'Whole company', number: 'CB/CBE/0048210', status: 'Active', expires: '—' },
    { id: 2, entity: 'slh', type: 'ESI', scope: 'Whole company', number: '5600048210000101', status: 'Active', expires: '—' },
    { id: 3, entity: 'slh', type: 'GST', scope: 'Tamil Nadu', number: '33AAQCS2841N1ZP', status: 'Active', expires: '—' },
    { id: 4, entity: 'slh', type: 'FSSAI', scope: 'Hotel Sri Lakshmi', number: '12426014001984', status: 'Active', expires: '14 Jan 2027' },
    { id: 5, entity: 'hvpl', type: 'Professional tax', scope: 'Tamil Nadu', number: 'PT-HV-20891', status: 'Active', expires: '—' },
  ],
  banks: [
    { id: 1, entity: 'slh', bank: 'HDFC Bank', branch: 'Coonoor', ifsc: 'HDFC0001278', last4: '4812', usage: 'Salary', status: 'Active' },
    { id: 2, entity: 'slh', bank: 'ICICI Bank', branch: 'Ooty', ifsc: 'ICIC0000421', last4: '9016', usage: 'Statutory payments', status: 'Active' },
  ],
  departments: [
    { id: 1, name: 'Front Office', code: 'FO', cost: 'FO', entities: ['SLH', 'HVPL'], active: true },
    { id: 2, name: 'Housekeeping', code: 'HK', cost: 'HK', entities: ['SLH', 'HVPL'], active: true },
    { id: 3, name: 'Food and Beverage Service', code: 'FBS', cost: 'FBS', entities: ['SLH', 'HVPL'], active: true },
    { id: 4, name: 'Kitchen', code: 'KIT', cost: 'KIT', entities: ['SLH', 'HVPL'], active: true },
    { id: 5, name: 'Engineering and maintenance', code: 'ENG', cost: 'ENG', entities: ['SLH', 'HVPL'], active: true },
  ],
  designations: [
    { id: 1, code: 'FOM', name: 'Front Office Manager', department: 'Front Office', grade: 'M3' },
    { id: 2, code: 'FOE', name: 'Front Office Executive', department: 'Front Office', grade: 'S2' },
    { id: 3, code: 'RA', name: 'Room Attendant', department: 'Housekeeping', grade: 'S4' },
    { id: 4, code: 'CDP', name: 'Chef de Partie', department: 'Kitchen', grade: 'S2' },
    { id: 5, code: 'STW', name: 'Steward', department: 'Food and Beverage Service', grade: 'S4' },
  ],
  grades: [{ code: 'M1', name: 'Leadership' }, { code: 'M3', name: 'Manager' }, { code: 'S2', name: 'Skilled' }, { code: 'S4', name: 'Associate' }],
  employmentTypes: ['Permanent', 'Probation', 'Contract', 'Trainee'],
  numbering: { mode: 'entity', keepImported: true, series: [{ entity: 'slh', prefix: 'SLH-', digits: 5, next: 1 }, { entity: 'hvpl', prefix: 'HVPL-', digits: 5, next: 1 }] },
  holidays: [
    { id: 1, date: '01 Jan 2027', name: "New Year's Day", type: 'Optional' },
    { id: 2, date: '15 Jan 2027', name: 'Pongal', type: 'Paid' },
    { id: 3, date: '26 Jan 2027', name: 'Republic Day', type: 'National' },
    { id: 4, date: '01 May 2027', name: 'May Day', type: 'Paid' },
  ],
  holidayCoverage: false,
  shifts: [
    { id: 1, code: 'GEN', name: 'General', start: '09:30', end: '18:30', break: '60 min', scope: 'All' },
    { id: 2, code: 'MOR', name: 'Morning', start: '07:00', end: '15:00', break: '30 min', scope: 'All' },
    { id: 3, code: 'EVE', name: 'Evening', start: '15:00', end: '23:00', break: '30 min', scope: 'All' },
    { id: 4, code: 'NGT', name: 'Night', start: '23:00', end: '07:00', break: '30 min', scope: 'Hotels' },
  ],
  weeklyOffs: [{ id: 1, code: 'ROT1', name: 'One rotational day each week', scope: 'Outlets' }, { id: 2, code: 'SUN', name: 'Every Sunday', scope: 'Head office' }],
  users: [
    { id: 1, name: 'Niraj Gurav', email: 'niraj@hotelvivek.in', role: 'Master admin', scope: 'Whole group', status: 'Active', linked: 'Not linked yet' },
    { id: 2, name: 'Gerald A.', email: 'gerald@hotelvivek.in', role: 'HR admin', scope: 'Suresh Lakshan Hotels', status: 'Invited', linked: 'Not linked yet' },
    { id: 3, name: 'Meena S.', email: 'meena@hotelvivek.in', role: 'Outlet manager', scope: 'Hotel Vivek · Hopscotch', status: 'Invited', linked: 'Not linked yet' },
  ],
  employeeImport: { file: '', checked: false, total: 0, ready: 0, errors: 0, imported: 0, importedRecords: [] },
  live: false,
  goLiveDate: '2026-12-01',
};

function Btn({ children, primary = false, danger = false, icon: Icon, compact = false, ...props }) {
  return <button className={`ob-btn ${primary ? 'ob-btn--primary' : ''} ${danger ? 'ob-btn--danger' : ''} ${compact ? 'ob-btn--compact' : ''}`} {...props}>{Icon && <Icon size={15} />}{children}</button>;
}

function Pill({ children, tone = 'neutral' }) { return <span className={`ob-pill ob-pill--${tone}`}>{children}</span>; }

function Section({ title, description, actions, children, className = '' }) {
  return <section className={`ob-section ${className}`}><header><div><h3>{title}</h3>{description && <p>{description}</p>}</div>{actions && <div className="ob-section__actions">{actions}</div>}</header>{children}</section>;
}

function DataTable({ columns, rows, actions }) {
  if (!rows.length) return <Empty title="No records yet" text="Use the add action above to create the first record for this group." />;
  return <div className="ob-table-wrap"><table className="ob-table"><thead><tr>{columns.map(([key, label]) => <th key={key}>{label}</th>)}{actions && <th aria-label="Actions" />}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.id ?? row.code ?? 'row'}-${index}`}>{columns.map(([key,, render]) => <td key={key}>{render ? render(row) : row[key]}</td>)}{actions && <td><div className="ob-row-actions">{actions(row)}</div></td>}</tr>)}</tbody></table></div>;
}

function Empty({ icon: Icon = FileCheck2, title, text, action }) {
  return <div className="ob-empty"><span><Icon size={20} /></span><h4>{title}</h4><p>{text}</p>{action}</div>;
}

function EntitySwitch({ data, selected, setSelected }) {
  return <div className="ob-entity-switch">{data.entities.map((entity) => <button key={entity.id} className={selected === entity.id ? 'active' : ''} onClick={() => setSelected(entity.id)}><span>{entity.code}</span><div><strong>{entity.short}</strong><small>{data.outlets.filter((outlet) => outlet.entity === entity.id).length} outlets</small></div><Check size={14} /></button>)}</div>;
}

function Modal({ model, close }) {
  const [error, setError] = useState('');
  useEffect(() => { setError(''); }, [model]);
  if (!model) return null;
  const submit = (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const problem = model.onSave(values);
      if (typeof problem === 'string') { setError(problem); return; }
      close();
    } catch (problem) { setError(problem.message || 'Unable to save. Check the values and try again.'); }
  };
  return <div className="ob-modal-layer"><button className="ob-modal-scrim" aria-label="Close dialog" onClick={close} /><form className="ob-modal" role="dialog" aria-modal="true" aria-label={model.title} onSubmit={submit}><header><div><span className="ob-modal__icon">{model.icon || <Plus size={18} />}</span><div><h3>{model.title}</h3><p>{model.description}</p></div></div><button type="button" className="ob-icon-btn" aria-label="Close" onClick={close}><X size={18} /></button></header><div className="ob-modal__fields">{error && <p className="gw-error" role="alert">{error}</p>}{model.fields.map((field) => <label className={field.wide ? 'wide' : ''} key={field.name}><span>{field.label}{field.required && <em>*</em>}</span>{field.type === 'select' ? <select name={field.name} defaultValue={field.value || ''} required={field.required}>{field.options.map((option) => <option value={typeof option === 'string' ? option : option.value} key={typeof option === 'string' ? option : option.value}>{typeof option === 'string' ? option : option.label}</option>)}</select> : field.type === 'textarea' ? <textarea name={field.name} defaultValue={field.value || ''} required={field.required} /> : <input name={field.name} type={field.type || 'text'} readOnly={field.readOnly} min={field.type === 'number' ? '0' : undefined} defaultValue={field.value || ''} placeholder={field.placeholder || ''} required={field.required} />}{field.help && <small>{field.help}</small>}</label>)}</div><footer><Btn type="button" onClick={close}>Cancel</Btn><Btn type="submit" primary>{model.submitLabel || 'Save'}</Btn></footer></form></div>;
}

function ImportButton({ label = 'Import', onFile, compact = false }) {
  const ref = useRef(null);
  return <><Btn icon={Upload} compact={compact} onClick={() => ref.current?.click()}>{label}</Btn><input className="ob-hidden-input" ref={ref} type="file" accept=".xlsx,.xls,.csv" onChange={(event) => event.target.files[0] && onFile(event.target.files[0])} /></>;
}

function downloadTemplate(name, headers, rows = []) {
  const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  const blob = new Blob([[headers, ...rows].map(row => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function StepEntities({ data, update, selected, setSelected, form, notify, editRecord, importRows }) {
  const entity = data.entities.find((item) => item.id === selected) || data.entities[0];
  const edit = () => form({
    title: 'Edit legal entity', description: 'Changes remain in draft until go-live.', icon: <Building2 size={18} />, submitLabel: 'Save entity',
    fields: [
      { name: 'parentEntityId', label: 'Parent company', value: entity.parentEntityId, type: 'select', options: parentOptions(data.entities, entity.id, 'parentEntityId', 'Directly under group'), wide: true },
      { name: 'name', label: 'Registered name', value: entity.name, required: true, wide: true }, { name: 'short', label: 'Short name', value: entity.short, required: true },
      { name: 'code', label: 'Entity code', value: entity.code, required: true, readOnly: true }, { name: 'state', label: 'Registered state', value: entity.state, type: 'select', options: ['Tamil Nadu', 'Karnataka', 'Kerala'] },
      { name: 'pan', label: 'PAN', value: entity.pan, required: true }, { name: 'address', label: 'Registered address', value: entity.address || '', wide: true },
    ], onSave: (values) => { update({ ...data, entities: data.entities.map((item) => item.id === entity.id ? { ...item, ...values, code: values.code.toUpperCase() } : item) }); notify('Legal entity updated'); },
  });
  const add = (parentEntityId = '') => form({
    title: 'Add legal entity', description: 'Create another company inside this tenant.', icon: <Building2 size={18} />, submitLabel: 'Add entity',
    fields: [{ name: 'parentEntityId', label: 'Parent company', value: parentEntityId, type: 'select', options: parentOptions(data.entities, '', 'parentEntityId', 'Directly under group'), wide: true }, { name: 'name', label: 'Registered name', required: true, wide: true }, { name: 'short', label: 'Short name', required: true }, { name: 'code', label: 'Entity code', required: true, placeholder: 'e.g. VFR' }, { name: 'state', label: 'Registered state', type: 'select', options: ['Tamil Nadu', 'Karnataka', 'Kerala'] }, { name: 'pan', label: 'PAN', required: true }, { name: 'address', label: 'Registered address', wide: true }],
    onSave: (values) => { if (data.entities.some(item => item.code === values.code.toUpperCase())) return 'That company code already exists.'; const id = crypto.randomUUID(); update({ ...data, entities: [...data.entities, { ...values, id, code: values.code.toUpperCase(), status: 'Active', signatories: [] }] }); setSelected(id); notify('Legal entity added'); },
  });
  const addSignatory = () => form({ title: 'Add authorised signatory', description: `For ${entity.short}`, icon: <UserCog size={18} />, fields: [{ name: 'name', label: 'Full name', required: true }, { name: 'designation', label: 'Designation', required: true }, { name: 'from', label: 'Authorised from', type: 'date' }, { name: 'to', label: 'Authorised until', type: 'date' }], onSave: (values) => { update({ ...data, entities: data.entities.map((item) => item.id === entity.id ? { ...item, signatories: [...item.signatories, values] } : item) }); notify('Signatory added'); } });
  if (!entity) return <Section title="Your group's legal entities" description="Create the first company to begin the ten-step setup."><Empty icon={Building2} title="No legal entities yet" text="Start with a registered company. Its outlets, registrations and people will be configured in the following steps." action={<Btn primary icon={Plus} onClick={() => add()}>Add legal entity</Btn>} /></Section>;
  return <div className="ob-content-stack"><HierarchyTree data={data} onSelect={node => setSelected(node.key.startsWith('e:') ? node.id : node.entity)} onAddCompany={add} /><div className="ob-two-column"><aside className="ob-selector-panel"><div className="ob-selector-panel__label">Legal entities <Pill tone="violet">{data.entities.length}</Pill></div>{data.entities.map((item) => <button key={item.id} className={selected === item.id ? 'active' : ''} onClick={() => setSelected(item.id)}><span>{item.code.slice(0, 2)}</span><div><strong>{item.short}</strong><small>{item.code} · {item.state}</small></div><ChevronRight size={15} /></button>)}<Btn icon={Plus} onClick={() => add()}>Add legal entity</Btn><ImportButton label="Import CSV" onFile={(file) => importRows('entities', file)} /></aside><div className="ob-content-stack"><Section title="Company details" description="Legal identity used for payroll, tax and registrations." actions={<Btn icon={Pencil} onClick={edit}>Edit details</Btn>}><dl className="ob-detail-grid"><div><dt>Registered name</dt><dd>{entity.name}</dd></div><div><dt>Entity code</dt><dd>{entity.code}</dd></div><div><dt>PAN</dt><dd className="mono">{entity.pan || 'Not configured'}</dd></div><div><dt>Parent path</dt><dd>{entity.parentEntityId ? hierarchyPath(data.entities, entity.parentEntityId, 'parentEntityId') : data.groupName || 'Group'}</dd></div><div><dt>Registered state</dt><dd>{entity.state || 'Not configured'}</dd></div><div><dt>Status</dt><dd><Pill tone="green">Active</Pill></dd></div></dl></Section><Section title="Authorised signatories" description="People permitted to sign statutory and payroll documents." actions={<Btn icon={Plus} onClick={addSignatory}>Add signatory</Btn>}>{entity.signatories.length ? <DataTable columns={[["name", "Name"], ["designation", "Designation"], ["from", "From", (row) => row.from || 'Since incorporation'], ["to", "Until", (row) => row.to || 'No end date']]} rows={entity.signatories.map((row, index) => ({ ...row, id: index }))} actions={(row) => <button className="ob-link" onClick={() => { update({ ...data, entities: data.entities.map((item) => item.id === entity.id ? { ...item, signatories: item.signatories.filter((_, index) => index !== row.id) } : item) }); notify('Signatory removed'); }}>Remove</button>} /> : <Empty icon={UserCog} title="No signatories yet" text="Add at least one person who can authorise payroll and statutory filings." action={<Btn icon={Plus} onClick={addSignatory}>Add signatory</Btn>} />}</Section></div></div></div>;
}

function StepOutlets({ data, update, selected, setSelected, form, notify, importRows }) {
  const rows = data.outlets.filter(item => item.entity === selected);
  const open = (owner, parentOutletId = '', record) => {
    setSelected(owner);
    const siblings = data.outlets.filter(item => item.entity === owner);
    form({ title: record ? 'Edit outlet' : 'Add outlet', description: 'Nest outlets within their owning company, with no fixed depth.', fields: [
      { name: 'name', label: 'Outlet name', value: record?.name, required: true, wide: true },
      { name: 'code', label: 'Code', value: record?.code, required: true, readOnly: Boolean(record) },
      { name: 'category', label: 'Category', value: record?.category, type: 'select', options: (data.categories || categoryDefaults).filter(item => item.active).map(item => item.name) },
      { name: 'parentOutletId', label: 'Parent outlet', value: record?.parentOutletId || parentOutletId, type: 'select', options: parentOptions(siblings, record?.id, 'parentOutletId', 'Directly under company'), wide: true },
      { name: 'city', label: 'City', value: record?.city, required: true }, { name: 'radius', label: 'Attendance radius (m)', value: record?.radius || '150', type: 'number' },
    ], onSave: values => {
      if (siblings.some(item => item.id !== record?.id && item.code === values.code.toUpperCase())) return 'That outlet code already exists in this company.';
      const saved = { ...record, ...values, id: record?.id || crypto.randomUUID(), code: values.code.toUpperCase(), entity: owner, status: record?.status || 'Active' };
      update({ ...data, outlets: record ? data.outlets.map(item => item.id === record.id ? saved : item) : [...data.outlets, saved] });
      notify(record ? 'Outlet updated' : 'Outlet added');
    } });
  };
  return <div className="ob-content-stack"><HierarchyTree data={data} onAddOutlet={(owner, parent) => open(owner, parent)} /><EntitySwitch data={data} selected={selected} setSelected={setSelected} /><Section title={'Outlets of ' + (data.entities.find(item => item.id === selected)?.short || '')} description="The full path follows parent IDs, including after a rename." actions={<><Btn icon={Download} onClick={() => downloadTemplate('outlets-template', ['name', 'code', 'category', 'city', 'parent_outlet_code'])}>Template</Btn><ImportButton onFile={file => importRows('outlets', file, selected)} /><Btn primary icon={Plus} onClick={() => open(selected)}>Add outlet</Btn></>}><DataTable columns={[["code", "Code"], ["name", "Outlet"], ["category", "Category"], ["city", "City"], ["path", "Structure path", row => hierarchyPath(data.outlets, row.id, 'parentOutletId')], ["status", "Status"]]} rows={rows} actions={row => <><button className="ob-link" onClick={() => open(row.entity, '', row)}>Edit</button><button className="ob-link" onClick={() => open(row.entity, row.id)}>Add child outlet</button><button className="ob-link" onClick={() => { update({ ...data, outlets: data.outlets.map(item => item.id === row.id ? { ...item, status: item.status === 'Active' ? 'Inactive' : 'Active' } : item) }); notify('Outlet status changed'); }}>{row.status === 'Active' ? 'Deactivate' : 'Activate'}</button></>} /></Section></div>;
}

function StepRegistrations({ data, update, selected, setSelected, form, notify, editRecord, importRows }) {
  const rows = data.registrations.filter((item) => item.entity === selected);
  const add = () => form({ title: 'Add registration', description: 'The scope changes automatically with the registration type.', icon: <ShieldCheck size={18} />, submitLabel: 'Add registration', fields: [{ name: 'type', label: 'Registration type', type: 'select', options: ['PF (EPFO)', 'ESI', 'GST', 'Professional tax', 'Labour welfare fund', 'Shops and Establishments', 'FSSAI', 'CLRA'] }, { name: 'scope', label: 'Applies to', type: 'select', options: ['Whole company', 'Tamil Nadu', ...data.outlets.filter((item) => item.entity === selected).map((item) => item.name)] }, { name: 'number', label: 'Registration number', required: true, wide: true }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Applied', 'Exempt'] }, { name: 'expires', label: 'Expires on', type: 'date' }], onSave: (values) => { update({ ...data, registrations: [...data.registrations, { ...values, id: Date.now(), entity: selected, expires: values.expires || '—' }] }); notify('Registration added'); } });
  return <div className="ob-content-stack"><EntitySwitch data={data} selected={selected} setSelected={setSelected} />{!data.preview && <div className="ob-alert ob-alert--amber"><Clock3 size={18} /><div><strong>Renewal approaching</strong><p>FSSAI for Hotel Sri Lakshmi expires on 14 January 2027. HR will be reminded 60 and 30 days before.</p></div><Btn compact onClick={() => notify('Renewal task assigned to Gerald')}>Assign owner</Btn></div>}<Section title="Registrations & licences" description="Company, state and outlet-level registrations in one register." actions={<><Btn icon={Download} onClick={() => { downloadTemplate('registrations-template', ['entity_code', 'type', 'scope', 'number', 'status', 'issued_on', 'expires_on']); notify('Registration template downloaded'); }}>Template</Btn><ImportButton onFile={(file) => importRows('registrations', file, selected)} /><Btn primary icon={Plus} onClick={add}>Add registration</Btn></>}><DataTable columns={[["type", "Type"], ["scope", "Applies to"], ["number", "Number", (row) => <span className="mono">{row.number}</span>], ["status", "Status", (row) => <Pill tone={row.status === 'Active' ? 'green' : 'amber'}>{row.status}</Pill>], ["expires", "Expires"]]} rows={rows} actions={(row) => <><button className="ob-link" onClick={() => editRecord('registrations', row, [{ name: 'type', label: 'Type' }, { name: 'scope', label: 'Applies to' }, { name: 'number', label: 'Registration number', required: true }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Applied', 'Exempt'] }, { name: 'expires', label: 'Expires on', type: 'date' }])}>Edit</button><button className="ob-link" onClick={() => { update({ ...data, registrations: data.registrations.filter((item) => item.id !== row.id) }); notify('Registration removed'); }}>Remove</button></>} /></Section></div>;
}

function StepBanks({ data, update, selected, setSelected, form, notify }) {
  const rows = data.banks.filter((item) => item.entity === selected);
  const add = () => form({ title: 'Add bank account', description: 'Enter the IFSC first. Account numbers are masked after save.', icon: <Banknote size={18} />, submitLabel: 'Add account', fields: [{ name: 'ifsc', label: 'IFSC', required: true, wide: true, placeholder: 'e.g. HDFC0001278' }, { name: 'bank', label: 'Bank', value: data.preview ? '' : 'HDFC Bank', required: true }, { name: 'branch', label: 'Branch', value: data.preview ? '' : 'Ooty', required: true }, { name: 'account', label: 'Account number', type: 'password', required: true, wide: true }, { name: 'confirm', label: 'Confirm account number', required: true, wide: true }, { name: 'usage', label: 'Used for', type: 'select', options: ['Salary', 'Statutory payments', 'Reimbursements'], wide: true }], onSave: (values) => { if (values.account !== values.confirm) return 'Account numbers do not match. Check both values and save again.'; if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(values.ifsc.toUpperCase())) return 'Enter a valid 11-character IFSC.'; update({ ...data, banks: [...data.banks, { id: Date.now(), entity: selected, bank: values.bank, branch: values.branch, ifsc: values.ifsc.toUpperCase(), last4: values.account.slice(-4), usage: values.usage, status: 'Active' }] }); notify('Bank account added; only the last four digits are retained'); } });
  return <div className="ob-content-stack"><EntitySwitch data={data} selected={selected} setSelected={setSelected} />{!rows.some((item) => item.usage === 'Salary' && item.status === 'Active') && <div className="ob-alert ob-alert--red"><AlertCircle size={18} /><div><strong>Salary account required</strong><p>This entity cannot go live until an active salary account is added.</p></div><Btn primary compact onClick={add}>Add salary account</Btn></div>}<Section title="Payment accounts" description="Only the last four digits are visible after an account is saved." actions={<Btn primary icon={Plus} onClick={add}>Add account</Btn>}>{rows.length ? <div className="ob-bank-grid">{rows.map((row) => <article key={row.id}><div className="ob-bank-card__top"><span><Landmark size={19} /></span><Pill tone={row.status === 'Active' ? 'green' : 'neutral'}>{row.status}</Pill></div><h4>{row.bank}</h4><p>{row.branch} · {row.ifsc}</p><strong>•••• •••• •••• {row.last4}</strong><footer><Pill tone={row.usage === 'Salary' ? 'violet' : 'blue'}>{row.usage}</Pill><button className="ob-link" onClick={() => { update({ ...data, banks: data.banks.map((item) => item.id === row.id ? { ...item, status: item.status === 'Active' ? 'Inactive' : 'Active' } : item) }); notify('Account status changed'); }}>{row.status === 'Active' ? 'Deactivate' : 'Activate'}</button></footer></article>)}</div> : <Empty icon={Banknote} title="No accounts for this entity" text="Add a salary or statutory payment account to continue." action={<Btn primary icon={Plus} onClick={add}>Add account</Btn>} />}</Section></div>;
}

function StepOrganisation({ data, update, form, notify, editRecord, importRows }) {
  const [tab, setTab] = useState('departments');
  const addDepartment = () => form({ title: 'Add department', description: 'Departments can be shared across legal entities.', icon: <Layers3 size={18} />, fields: [{ name: 'name', label: 'Department name', required: true, wide: true }, { name: 'code', label: 'Department code', required: true }, { name: 'cost', label: 'Default cost centre', required: true }], onSave: (values) => { update({ ...data, departments: [...data.departments, { ...values, id: Date.now(), code: values.code.toUpperCase(), entities: data.entities.map(item => item.code), active: true }] }); notify('Department added'); } });
  const addDesignation = () => form({ title: 'Add designation', description: 'A designation can be used with any department.', icon: <UserCog size={18} />, fields: [{ name: 'name', label: 'Designation', required: true, wide: true }, { name: 'code', label: 'Code', required: true }, { name: 'department', label: 'Usual department', type: 'select', options: data.departments.map((item) => item.name) }, { name: 'grade', label: 'Grade', type: 'select', options: data.grades.map((item) => item.code) }], onSave: (values) => { update({ ...data, designations: [...data.designations, { ...values, id: Date.now(), code: values.code.toUpperCase() }] }); notify('Designation added'); } });
  return <div className="ob-content-stack"><div className="ob-subtabs">{[['departments', 'Departments'], ['designations', 'Designations'], ['grades', 'Grades'], ['types', 'Employment types']].map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}<span>{id === 'departments' ? data.departments.length : id === 'designations' ? data.designations.length : id === 'grades' ? data.grades.length : data.employmentTypes.length}</span></button>)}</div>{tab === 'departments' && <Section title="Departments" description="Shared across the group, with entity-level availability." actions={<><ImportButton onFile={(file) => importRows('departments', file)} /><Btn primary icon={Plus} onClick={addDepartment}>Add department</Btn></>}><DataTable columns={[["code", "Code"], ["name", "Department"], ["cost", "Cost centre"], ["entities", "Used by", (row) => <div className="ob-pills">{row.entities.map((item) => <Pill key={item}>{item}</Pill>)}</div>], ["active", "Status", (row) => <Pill tone={row.active ? 'green' : 'neutral'}>{row.active ? 'Active' : 'Off'}</Pill>]]} rows={data.departments} actions={(row) => <button className="ob-link" onClick={() => { update({ ...data, departments: data.departments.map((item) => item.id === row.id ? { ...item, active: !item.active } : item) }); notify('Department status changed'); }}>{row.active ? 'Turn off' : 'Turn on'}</button>} /></Section>}{tab === 'designations' && <Section title="Designations" description="Job titles, usual department and pay grade." actions={<><ImportButton onFile={(file) => importRows('designations', file)} /><Btn primary icon={Plus} onClick={addDesignation}>Add designation</Btn></>}><DataTable columns={[["code", "Code"], ["name", "Designation"], ["department", "Usual department"], ["grade", "Grade", (row) => <Pill tone="violet">{row.grade}</Pill>]]} rows={data.designations} actions={row => <button className="ob-link" onClick={() => editRecord('designations', row, [{ name: 'name', label: 'Designation', required: true }, { name: 'department', label: 'Department', type: 'select', options: data.departments.map(item => item.name) }, { name: 'grade', label: 'Grade', type: 'select', options: data.grades.map(item => item.code) }])}>Edit</button>} /></Section>}{tab === 'grades' && <Section title="Grades & pay bands" description="Grades drive eligibility, leave rules and compensation bands." actions={<Btn primary icon={Plus} onClick={() => form({ title: 'Add grade', fields: [{ name: 'code', label: 'Code', required: true }, { name: 'name', label: 'Grade name', required: true }], onSave: values => { update({ ...data, grades: [...data.grades, values] }); notify('Grade added'); } })}>Add grade</Btn>}><div className="ob-tile-grid">{data.grades.map((grade) => <article key={grade.code}><Pill tone="violet">{grade.code}</Pill><h4>{grade.name}</h4><p>Shared across all entities</p><button className="ob-link" onClick={() => editRecord('grades', grade, [{ name: 'code', label: 'Code' }, { name: 'name', label: 'Grade name', required: true }])}>Edit grade</button></article>)}</div></Section>}{tab === 'types' && <Section title="Employment types" description="Standard engagement types available during hiring." actions={<Btn primary icon={Plus} onClick={() => form({ title: 'Add employment type', fields: [{ name: 'name', label: 'Employment type', required: true }], onSave: values => { update({ ...data, employmentTypes: [...data.employmentTypes, values.name] }); notify('Employment type added'); } })}>Add type</Btn>}><div className="ob-tile-grid">{data.employmentTypes.map((type) => <article key={type}><Pill tone="green">Active</Pill><h4>{type}</h4><p>Available in employee records</p><button className="ob-link" onClick={() => form({ title: 'Configure employment type', fields: [{ name: 'name', label: 'Name', value: type, required: true }], onSave: values => { update({ ...data, employmentTypes: data.employmentTypes.map(item => item === type ? values.name : item) }); notify('Employment type updated'); } })}>Configure</button></article>)}</div></Section>}</div>;
}

function StepNumbering({ data, update, notify }) {
  const numbering = data.numbering;
  const groupSeries = numbering.groupSeries || { entity: 'group', prefix: `${data.groupCode || 'HV'}-`, digits: 5, next: 1 };
  const displayedSeries = numbering.mode === 'group' ? [groupSeries] : numbering.series;
  const editSeries = (entity, key, value) => {
    const numeric = key === 'digits' || key === 'next';
    const clean = numeric ? Math.max(key === 'digits' ? 3 : 1, Math.min(key === 'digits' ? 8 : Number.MAX_SAFE_INTEGER, Math.floor(Number(value) || 1))) : value;
    update({ ...data, numbering: { ...numbering, ...(entity === 'group' ? { groupSeries: { ...groupSeries, [key]: clean } } : { series: numbering.series.map(item => item.entity === entity ? { ...item, [key]: clean } : item) }) } });
  };
  return <div className="ob-content-stack"><Section title="Numbering style" description="Employee codes are permanent and never reused."><div className="ob-choice-grid"><button className={numbering.mode === 'group' ? 'active' : ''} onClick={() => update({ ...data, numbering: { ...numbering, mode: 'group' } })}><span><Users size={19} /></span><div><strong>One series for the whole group</strong><p>{data.groupCode || 'HV'}-00001, {data.groupCode || 'HV'}-00002… regardless of company.</p></div><CheckCircle2 size={18} /></button><button className={numbering.mode === 'entity' ? 'active' : ''} onClick={() => update({ ...data, numbering: { ...numbering, mode: 'entity' } })}><span><Building2 size={19} /></span><div><strong>One series per legal entity</strong><p>Each company numbers its own employees.</p></div><CheckCircle2 size={18} /></button></div></Section><Section title="Employee code series" description="The live preview updates as you edit."><div className="ob-series-list">{displayedSeries.map((series) => { const entity = series.entity === 'group' ? { code: data.groupCode || 'HV', short: data.groupName || 'Whole group' } : data.entities.find((item) => item.id === series.entity); const preview = `${series.prefix}${String(series.next).padStart(series.digits, '0')}`; return <div key={series.entity}><div className="ob-series-entity"><span>{entity?.code}</span><div><strong>{entity?.short}</strong><small>Next employee receives</small></div><em>{preview}</em></div><label><span>Prefix</span><input value={series.prefix} onChange={(event) => editSeries(series.entity, 'prefix', event.target.value.toUpperCase())} /></label><label><span>Digits</span><input type="number" min="3" max="8" value={series.digits} onChange={(event) => editSeries(series.entity, 'digits', event.target.value)} /></label><label><span>Next number</span><input type="number" min="1" value={series.next} onChange={(event) => editSeries(series.entity, 'next', event.target.value)} /></label></div>; })}</div><label className="ob-check"><input type="checkbox" checked={numbering.keepImported} onChange={(event) => update({ ...data, numbering: { ...numbering, keepImported: event.target.checked } })} /><span><strong>Keep codes from the import file when provided</strong><small>New codes continue after the highest imported number.</small></span></label><div className="surface-actions"><Btn primary onClick={() => notify('Number series saved')}>Save series</Btn></div></Section></div>;
}

function StepTime({ data, update, form, notify, editRecord, importRows }) {
  const [tab, setTab] = useState('holidays');
  const addHoliday = () => form({ title: 'Add holiday', description: 'Add a date to this group’s holiday calendar.', icon: <CalendarDays size={18} />, fields: [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'name', label: 'Holiday name', required: true }, { name: 'type', label: 'Holiday type', type: 'select', options: ['National', 'Paid', 'Optional'] }], onSave: (values) => { update({ ...data, holidays: [...data.holidays, { ...values, id: Date.now(), date: new Date(values.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) }] }); notify('Holiday added'); } });
  const addShift = () => form({ title: 'Add shift', description: 'Define working hours and break duration.', icon: <Clock3 size={18} />, fields: [{ name: 'name', label: 'Shift name', required: true }, { name: 'code', label: 'Code', required: true }, { name: 'start', label: 'Start time', type: 'time', required: true }, { name: 'end', label: 'End time', type: 'time', required: true }, { name: 'break', label: 'Break', value: '30 min' }, { name: 'scope', label: 'Used by', type: 'select', options: ['All', 'Hotels', 'Restaurants'] }], onSave: (values) => { update({ ...data, shifts: [...data.shifts, { ...values, id: Date.now(), code: values.code.toUpperCase() }] }); notify('Shift added'); } });
  return <div className="ob-content-stack"><div className="ob-subtabs">{[['holidays', 'Holiday calendar'], ['shifts', 'Shifts'], ['offs', 'Weekly offs']].map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>{!data.holidayCoverage && <div className="ob-alert ob-alert--amber"><AlertCircle size={18} /><div><strong>Coverage incomplete</strong><p>Some outlets do not have a holiday calendar yet.</p></div><Btn compact primary disabled={!data.outlets.length || !data.holidays.length} onClick={() => { update({ ...data, holidayCoverage: true }); notify('Holiday calendar applied to every outlet'); }}>Apply to all outlets</Btn></div>}{tab === 'holidays' && <Section title={data.preview ? `${data.groupCode} · Holiday calendar` : 'TN-2027 · Tamil Nadu'} description="Applied by state or overridden per outlet." actions={<><Btn icon={RefreshCw} disabled={!data.holidays.some(item => new Date(item.date).getFullYear() < new Date().getFullYear())} title="Available when last year's holidays exist" onClick={() => { const previous = data.holidays.filter(item => new Date(item.date).getFullYear() === new Date().getFullYear() - 1); const copied = previous.map(item => { const date = new Date(item.date); date.setFullYear(date.getFullYear() + 1); return { ...item, id: crypto.randomUUID(), date: date.toISOString().slice(0, 10) }; }).filter(item => !data.holidays.some(existing => existing.name === item.name && new Date(existing.date).getTime() === new Date(item.date).getTime())); update({ ...data, holidays: [...data.holidays, ...copied] }); notify(`${copied.length} holidays copied`); }}>Copy last year</Btn><Btn primary icon={Plus} onClick={addHoliday}>Add holiday</Btn></>}><DataTable columns={[["date", "Date"], ["name", "Holiday"], ["type", "Type", (row) => <Pill tone={row.type === 'National' ? 'violet' : row.type === 'Paid' ? 'green' : 'neutral'}>{row.type}</Pill>]]} rows={data.holidays} actions={(row) => <button className="ob-link" onClick={() => { update({ ...data, holidays: data.holidays.filter((item) => item.id !== row.id) }); notify('Holiday removed'); }}>Remove</button>} /></Section>}{tab === 'shifts' && <Section title="Shifts" description="Standard timings available to rosters and attendance." actions={<><ImportButton onFile={(file) => importRows('shifts', file)} /><Btn primary icon={Plus} onClick={addShift}>Add shift</Btn></>}><DataTable columns={[["code", "Code"], ["name", "Shift"], ["start", "Start"], ["end", "End"], ["break", "Break"], ["scope", "Used by"]]} rows={data.shifts} actions={row => <button className="ob-link" onClick={() => editRecord('shifts', row, [{ name: 'name', label: 'Shift name', required: true }, { name: 'start', label: 'Starts', type: 'time', required: true }, { name: 'end', label: 'Ends', type: 'time', required: true }, { name: 'break', label: 'Break' }, { name: 'scope', label: 'Used by' }])}>Edit</button>} /></Section>}{tab === 'offs' && <Section title="Weekly off patterns" description="Patterns can be assigned by employee or roster group." actions={<Btn primary icon={Plus} onClick={() => form({ title: 'Add weekly off pattern', description: 'Create a reusable weekly-off rule.', icon: <CalendarDays size={18} />, fields: [{ name: 'code', label: 'Code', required: true }, { name: 'name', label: 'Pattern', required: true, wide: true }, { name: 'scope', label: 'Used by', value: 'All outlets' }], onSave: (values) => { update({ ...data, weeklyOffs: [...data.weeklyOffs, { ...values, id: Date.now(), code: values.code.toUpperCase() }] }); notify('Weekly off pattern added'); } })}>Add pattern</Btn>}><DataTable columns={[["code", "Code"], ["name", "Pattern"], ["scope", "Used by"]]} rows={data.weeklyOffs} actions={row => <button className="ob-link" onClick={() => editRecord('weeklyOffs', row, [{ name: 'name', label: 'Pattern', required: true }, { name: 'scope', label: 'Used by', required: true }])}>Edit</button>} /></Section>}</div>;
}

function StepUsers({ data, update, form, notify, editRecord, importRows }) {
  const invite = () => form({ title: 'Invite admin user', description: 'Prepare an invitation for this group. No email is sent in this frontend preview.', icon: <UserCog size={18} />, submitLabel: 'Send invite', fields: [{ name: 'name', label: 'Full name', required: true, wide: true }, { name: 'email', label: 'Work email', type: 'email', required: true, wide: true }, { name: 'role', label: 'Role', type: 'select', options: ['Outlet manager', 'HR admin', 'Payroll admin', 'Master admin'] }, { name: 'scope', label: 'Can see', type: 'select', options: ['Whole group', ...data.entities.map((item) => item.short), ...data.outlets.map((item) => item.name)] }], onSave: (values) => { update({ ...data, users: [...data.users, { ...values, id: Date.now(), status: 'Invited', linked: 'Not linked yet' }] }); notify(`Invite prepared for ${values.email}`); } });
  return <div className="ob-content-stack"><div className="ob-metric-row"><div><span><Users size={17} /></span><p>Admin users</p><strong>{data.users.length}</strong></div><div><span><KeyRound size={17} /></span><p>Active</p><strong>{data.users.filter((item) => item.status === 'Active').length}</strong></div><div><span><Clock3 size={17} /></span><p>Invites pending</p><strong>{data.users.filter((item) => item.status === 'Invited').length}</strong></div></div><Section title="Admin users" description="Admin access is separate from employee self-service." actions={<Btn primary icon={Plus} onClick={invite}>Invite admin</Btn>}><DataTable columns={[["name", "User", (row) => <div className="ob-person-cell"><span>{row.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><strong>{row.name}</strong><small>{row.email}</small></div></div>], ["role", "Role", (row) => <Pill tone="violet">{row.role}</Pill>], ["scope", "Can see"], ["status", "Status", (row) => <Pill tone={row.status === 'Active' ? 'green' : 'amber'}>{row.status}</Pill>], ["linked", "Employee record"]]} rows={data.users} actions={(row) => <button className="ob-link" onClick={() => row.status === 'Invited' ? (update({ ...data, users: data.users.map(item => item.id === row.id ? { ...item, lastInvite: new Date().toISOString() } : item) }), notify(`Preview invitation refreshed for ${row.email}`)) : editRecord('users', row, [{ name: 'name', label: 'Full name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'role', label: 'Role', type: 'select', options: ['Master admin', 'HR admin', 'Payroll admin', 'Outlet manager'] }, { name: 'scope', label: 'Can see', type: 'select', options: ['Whole group', ...data.entities.map(item => item.short)] }])}>{row.status === 'Invited' ? 'Resend' : 'Manage'}</button>} /></Section><div className="ob-note"><ShieldCheck size={17} /><p><strong>Least-privilege access.</strong> Entity scope includes future outlets under that entity. Outlet scope stays limited to selected locations.</p></div></div>;
}

function StepEmployees({ data, update, notify, form, reservedEmployeeCodes }) {
  const ref = useRef(null);
  const imp = data.employeeImport;
  const [adding, setAdding] = useState(false);
  const errors = imp.issues || [];
  const choose = async (file) => {
    if (!file.name.toLowerCase().endsWith('.csv')) { notify('For this preview, export your employee sheet as CSV and upload it.'); return; }
      try {
        const result = validateEmployeeCsv(await file.text(), data);
        update({ ...data, employeeImport: { ...imp, file: file.name, checked: true, ...result } });
        notify(`${result.ready} of ${result.total} rows ready for this group`);
      } catch (error) { notify(error.message); }
  };
  return <div className="ob-content-stack">{adding && <SingleEmployeeDialog reservedCodes={reservedEmployeeCodes} setup={data} onClose={() => setAdding(false)} onSave={next => { update(next); notify('Employee added to this group'); }} />}<Section title="Add people your way" description="Import CSV for a team, or add one person. Both paths share company, outlet and numbering checks." actions={<Btn primary icon={Plus} onClick={() => setAdding(true)}>Add employee</Btn>} /><section className="ob-import-hero"><div><Pill tone="violet">Dry run first</Pill><h3>Bring your existing employee data safely.</h3><p>Download the tenant-specific template, validate every row, then import only clean records.</p></div><div><Btn icon={Download} onClick={() => { downloadTemplate('employees-template', ['employee_number', 'first_name', 'last_name', 'date_of_birth', 'phone', 'email', 'date_of_joining', 'legal_entity_code', 'location_code', 'department_code', 'designation_code', 'grade_code', 'employment_type_code', 'shift_code', 'weekly_off_code', 'reports_to', 'monthly_gross']); notify('Employee template downloaded'); }}>Download template</Btn><Btn primary icon={Upload} onClick={() => ref.current?.click()}>Choose employee file</Btn><input ref={ref} className="ob-hidden-input" type="file" accept=".csv" onChange={(event) => { if (event.target.files[0]) choose(event.target.files[0]); event.target.value = ''; }} /></div></section>{imp.checked && <><div className="ob-file-card"><span><FileSpreadsheet size={21} /></span><div><strong>{imp.file}</strong><small>Validated just now · nothing changed in employee records</small></div><Pill tone="green"><Check size={12} /> Dry run complete</Pill><button className="ob-icon-btn" aria-label="Choose another file" onClick={() => ref.current?.click()}><RefreshCw size={16} /></button></div><div className="ob-import-stats"><div><span>Rows in file</span><strong>{imp.total}</strong></div><div><span>Ready to import</span><strong>{imp.ready}</strong></div><div className={imp.errors ? 'has-errors' : ''}><span>Need attention</span><strong>{imp.errors}</strong></div><div><span>Already imported</span><strong>{imp.imported}</strong></div></div></>}{errors.length > 0 && <Section title="Rows needing attention" description="Correct the row and revalidate, or download the error report." actions={<><Btn icon={Download} onClick={() => { downloadTemplate('employee-errors', ['row', 'employee', 'column', 'problem', 'suggestion'], errors.map(item => [item.id, item.employee, item.column, item.problem, item.suggestion])); notify('Error report downloaded'); }}>Error report</Btn></>}><DataTable columns={[["id", "Row"], ["employee", "Employee"], ["column", "Column", (row) => <span className="mono">{row.column}</span>], ["problem", "Problem"], ["suggestion", "Suggested fix", (row) => <Pill tone="violet">{row.suggestion}</Pill>]]} rows={errors} actions={row => <button className="ob-link" onClick={() => {
      const record = imp.sourceRecords?.[row.id - 2];
      if (!record) { notify('Upload a CSV to edit its rows.'); return; }
      form({ title: `Edit employee row ${row.id}`, fields: Object.keys(record).map(name => ({ name, label: name.replaceAll('_', ' '), value: record[name] })), onSave: values => {
        const sourceRecords = imp.sourceRecords.map((item, index) => index === row.id - 2 ? values : item);
        const text = serializeCsvRecords(sourceRecords);
        const result = validateEmployeeCsv(text, data);
        update({ ...data, employeeImport: { ...imp, ...result } });
        notify('Row updated and file revalidated');
      } });
    }}>Edit row</button>} /></Section>}<div className="ob-import-footer"><div><ShieldCheck size={18} /><p><strong>Import is idempotent.</strong> Rows already imported are recognised by employee number and skipped.</p></div><Btn primary icon={Users} disabled={!imp.ready || imp.errors > 0} onClick={() => { try { const next = addEmployeeRecords(data, imp.readyRecords || [], reservedEmployeeCodes); update({ ...next, employeeImport: { ...next.employeeImport, ready: 0, readyRecords: [] } }); notify(`${imp.ready} employee records imported`); } catch (error) { notify(error.message); } }}>Import {imp.ready} ready rows</Btn></div><Section title="Employees added" description="Individual entries and imported records for this group."><DataTable columns={[["employee_number", "Employee number"], ["first_name", "First name"], ["last_name", "Last name"], ["legal_entity_code", "Company"], ["location_code", "Outlet"], ["department_code", "Department"]]} rows={(imp.importedRecords || []).map(record => ({ ...record, id: record.employee_number }))} /></Section></div>;
}

function StepReview({ data, group, update, setStep, notify }) {
  const structureProblems = hierarchyIssues(normalizeHierarchy(data));
  const salaryMissing = data.entities.filter((entity) => !data.banks.some((bank) => bank.entity === entity.id && bank.usage === 'Salary' && bank.status === 'Active'));
  const checks = [
    { label: 'Company and outlet hierarchy', detail: structureProblems.join(' ') || 'Every parent belongs to this group; no cycles or orphan records.', pass: structureProblems.length === 0, step: 1 },
    { label: 'Legal entities', detail: `${data.entities.length} entities with PAN and registered state`, pass: data.entities.length > 0 && data.entities.every((item) => item.pan && item.state && item.signatories.length), step: 1 },
    { label: 'Registrations', detail: 'PF, ESI, GST and professional tax recorded for every company; exemptions can be marked Exempt.', pass: data.entities.length > 0 && data.entities.every(entity => ['PF (EPFO)', 'ESI', 'GST', 'Professional tax'].every(type => data.registrations.some(item => item.entity === entity.id && item.type === type))), step: 3 },
    { label: 'Bank accounts', detail: salaryMissing.length ? `${salaryMissing.map((item) => item.short).join(', ')} has no active salary account` : 'Every entity has an active salary account', pass: data.entities.length > 0 && salaryMissing.length === 0, step: 4 },
    { label: 'Outlets', detail: 'Every outlet has an entity and category', pass: data.outlets.length > 0 && data.outlets.every((item) => item.entity && item.category), step: 2 },
    { label: 'Holidays and shifts', detail: data.holidayCoverage ? 'All outlets are covered by a holiday calendar' : 'Some outlets have no holiday calendar', pass: data.holidayCoverage && data.holidays.length > 0 && data.shifts.length > 0 && data.weeklyOffs.length > 0, step: 7 },
    { label: 'Users and roles', detail: 'At least one active master admin', pass: data.users.some((item) => item.role === 'Master admin' && item.status === 'Active'), step: 8 },
    { label: 'Organisation', detail: 'Departments and designations configured', pass: data.departments.length > 0 && data.designations.length > 0, step: 5 },
    { label: 'Numbering', detail: 'Valid series configured for new employees', pass: data.numbering.mode === 'group' ? Boolean((data.numbering.groupSeries?.prefix || data.groupCode) && (data.numbering.groupSeries?.next || 1) > 0) : data.numbering.series.length > 0 && data.numbering.series.every(series => series.prefix && series.next > 0), step: 6 },
    { label: 'Employees added', detail: `${data.employeeImport.imported} employee records loaded`, pass: data.employeeImport.imported > 0, step: 9 },
  ];
  const blockers = checks.filter((item) => !item.pass);
  const apiOn = apiSettings().enabled;
  const exportSetup = () => {
    try {
      const snapshot = createSetupExport(group, { ...data, categories: data.categories || categoryDefaults }, checks);
      downloadSetupExport(snapshot);
      notify('Mock setup JSON downloaded');
    } catch { notify('Unable to download setup JSON. Please try again.'); }
  };
  return <div className="ob-review-layout"><div className="ob-content-stack"><section className="ob-structure"><header><div><Pill tone="violet">Tenant structure</Pill><h3>{data.groupName || 'Hotel Vivek Group'}</h3><p>{data.entities.length} companies · {data.outlets.length} outlets · {data.employeeImport.imported} employees</p></div><Layers3 size={24} /></header><HierarchyTree data={data} /></section><Section title="Setup checklist" description="Every blocker links back to the exact step that fixes it."><div className="ob-checklist">{checks.map((item) => <div key={item.label} className={item.pass ? 'pass' : 'block'}><span>{item.pass ? <Check size={16} /> : <AlertCircle size={16} />}</span><div><strong>{item.label}</strong><p>{item.detail}</p></div>{item.pass ? <Pill tone="green">Ready</Pill> : <Btn compact onClick={() => setStep(item.step)}>Fix now</Btn>}</div>)}</div></Section><Section title="Mock setup export" description="Download this group’s branding, company setup and review results as JSON. Available before and after preview go-live; no backend client is created." actions={<Btn icon={Download} onClick={exportSetup}>Download setup JSON</Btn>} />{apiOn && <BackendSetupPanel ui={{ Btn, Section, Pill }} snapshot={() => createSetupExport(group, { ...data, categories: data.categories || categoryDefaults }, checks)} goLiveDate={data.goLiveDate} live={data.live} onLive={() => update({ ...data, live: true })} setStep={setStep} notify={notify} />}</div><aside className="ob-go-live"><div className={`ob-launch-orb ${blockers.length ? '' : 'ready'}`}><span>{data.live ? <Check size={28} /> : blockers.length ? blockers.length : <Sparkles size={28} />}</span><strong>{data.live ? 'Live' : blockers.length ? `${blockers.length} blockers` : 'Ready'}</strong><small>{data.live ? 'Tenant activated' : blockers.length ? 'Resolve before launch' : 'All checks passed'}</small></div><h3>{data.live ? `${data.groupName || 'Hotel Vivek Group'} is live.` : 'Ready to launch?'}</h3><p>Complete setup to prepare attendance, leave and payroll. In this preview, invitations and payments are not sent.</p><label><span>Go-live date</span><input type="date" value={data.goLiveDate}  onChange={(event) => update({ ...data, goLiveDate: event.target.value })} /></label><Btn primary disabled={apiOn || blockers.length > 0 || !data.goLiveDate || data.live} onClick={() => { update({ ...data, live: true }); notify('Company setup completed for this group'); }}>{data.live ? 'Tenant is live' : 'Go live'}</Btn>{apiOn && !data.live && <small>Connected to the HRMS server: use Check, Save and Go live in the server panel.</small>}{!apiOn && blockers.length > 0 && <small>Fix {blockers.length} {blockers.length === 1 ? 'item' : 'items'} to enable go-live.</small>}<div className="ob-go-live__note"><ShieldCheck size={16} /><span>Setup remains editable after launch. Material changes are audit logged.</span></div></aside></div>;
}

const categoryDefaults = ['Hotel', 'Restaurant', 'Bar and restaurant', 'Café', 'Catering', 'Banquet', 'Production (B2B)', 'Head office'].map((name, index) => ({ id: 'platform-' + index, code: ['HOTEL', 'REST', 'BAR', 'CAFE', 'CATER', 'BANQ', 'PROD', 'HO'][index], name, active: true, source: 'Platform' }));

function MastersDrawer({ data, update, close, form, notify, importRows }) {
  const categories = data.categories || categoryDefaults;
  const saveCategories = next => update({ ...data, categories: next });
  const addCategory = () => form({
    title: 'Add outlet category',
    fields: [{ name: 'name', label: 'Category name', required: true }, { name: 'code', label: 'Code', required: true }],
    onSave: values => {
      if (categories.some(item => item.code === values.code.toUpperCase())) return 'That category code already exists.';
      saveCategories([...categories, { ...values, id: crypto.randomUUID(), code: values.code.toUpperCase(), source: 'Custom', active: true }]);
      notify('Category added');
    },
  });
  return <div className="ob-drawer-layer"><button className="ob-modal-scrim" aria-label="Close masters" onClick={close} /><aside className="ob-masters-drawer"><header><div><Pill tone="violet">Tenant masters</Pill><h3>Outlet categories</h3><p>Changes apply only to this group.</p></div><button aria-label="Close masters panel" className="ob-icon-btn" onClick={close}><X size={18} /></button></header><div className="ob-master-meta"><span><RefreshCw size={15} />Platform defaults + custom categories</span></div><div className="ob-master-list">{categories.map(category => <div key={category.id || category.code}><span>{category.code.slice(0, 4)}</span><div><strong>{category.name}</strong><small>{category.source || 'Custom'}</small></div><Pill tone={category.active ? 'green' : 'neutral'}>{category.active ? 'Active' : 'Off'}</Pill><button className="ob-link" onClick={() => { saveCategories(categories.map(item => item.code === category.code ? { ...item, active: !item.active } : item)); notify('Category availability updated'); }}>{category.active ? 'Turn off' : 'Turn on'}</button></div>)}</div><footer><ImportButton onFile={file => importRows('categories', file)} /><Btn primary icon={Plus} onClick={addCategory}>Add category</Btn></footer></aside></div>;
}

export function createTenantSetup(group) {
  const entities = group.entities.map((entity, index) => ({ ...entity, id: entity.id || `${group.id}-entity-${index}`, short: entity.short || entity.name, state: '', pan: '', address: '', status: 'Active', signatories: [] }));
  return {
    groupName: group.name, groupCode: group.code, preview: true,
    entities, outlets: [], registrations: [], banks: [], departments: [], designations: [], grades: [], employmentTypes: [],
    numbering: { mode: 'entity', keepImported: true, series: entities.map(entity => ({ entity: entity.id, prefix: entity.code + '-', digits: 5, next: 1 })) },
    holidays: [], holidayCoverage: false, shifts: [], weeklyOffs: [],
    users: [{ id: 'primary-admin', name: group.admin, email: group.email, role: 'Master admin', scope: 'Whole group', status: 'Active', linked: 'Not linked yet' }],
    employeeImport: { file: '', checked: false, total: 0, ready: 0, errors: 0, imported: 0 },
    live: false, goLiveDate: group.launchDate || new Date().toISOString().slice(0, 10),
  };
}

export function loadHotelSetup() {
  // PEAKHRMS-221: with the HRMS server on, start empty; the screen then loads what the database holds.
  if (serverMode()) return normalizeHierarchy(emptyServerSetup());
  try {
    const saved = JSON.parse(localStorage.getItem('peak-tenant-onboarding-v3')) || seed;
    // Older previews had simulated spreadsheet counters, not saved employee rows.
    if (saved.employeeImport?.file?.match(/\.xlsx?$/i) && !saved.employeeImport.sourceRecords) {
      const records = saved.employeeImport.importedRecords || [];
      saved.employeeImport = { file: '', checked: false, total: 0, ready: 0, errors: 0, imported: records.length, importedRecords: records };
    }
    return normalizeHierarchy(saved);
  } catch { return normalizeHierarchy(seed); }
}

export function TenantOnboarding({ onExit, group, value, onChange, initialStep = 1, reservedEmployeeCodes = [] }) {
  const emptyData = useMemo(() => group ? createTenantSetup(group) : null, [group?.id]);
  const [localData, setLocalData] = useState(() => {
    if (group) return null;
    return loadHotelSetup();
  });
  const data = useMemo(() => normalizeHierarchy(value || (group ? emptyData : localData)), [value, emptyData, localData]);
  const setData = (next) => {
    const series = next.entities.map(entity => next.numbering.series.find(item => item.entity === entity.id) || { entity: entity.id, prefix: entity.code + '-', digits: 5, next: 1 });
    const normalized = normalizeHierarchy({ ...next, holidayCoverage: next.outlets.length !== data.outlets.length ? false : next.holidayCoverage, numbering: { ...next.numbering, series } });
    const problems = hierarchyIssues(normalized);
    if (problems.length) throw new Error(problems.join(' '));
    if (onChange) onChange(normalized); else setLocalData(normalized);
  };
  const [step, setStep] = useState(initialStep);
  const [selectedEntity, setSelectedEntity] = useState(data.entities[0]?.id || '');
  useEffect(() => { if (!data.entities.some(item => item.id === selectedEntity)) setSelectedEntity(data.entities[0]?.id || ''); }, [data.entities, selectedEntity]);
  const [modal, setModal] = useState(null);
  const [mastersOpen, setMastersOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [savedAt, setSavedAt] = useState('Saved just now');
  // PEAKHRMS-221: read the setup from the database, save it there at every step
  const server = serverMode();
  const [signedIn, setSignedIn] = useState(() => Boolean(savedToken()));
  const [sync, setSync] = useState(server ? 'loading' : 'off');
  const [syncMessage, setSyncMessage] = useState('');
  const [serverErrors, setServerErrors] = useState([]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const apply = next => { const normalized = normalizeHierarchy(next); if (onChange) onChange(normalized); else setLocalData(normalized); };
  const lostSession = error => { if (error?.status === 401) { saveToken(''); setSignedIn(false); return true; } return false; };
  const loadFromServer = () => {
    if (!server) return;
    if (!signedIn) { setSync('signin'); return; }
    setSync('loading');
    fetchServerSetup(dataRef.current)
      .then(fresh => { apply(fresh); setSync('ready'); setSavedAt(fresh.savedOnServer ? 'Loaded from the database' : 'Nothing saved yet'); })
      .catch(error => { if (lostSession(error)) { setSync('signin'); return; } setSyncMessage(error?.message || ''); setSync('error'); });
  };
  useEffect(loadFromServer, [server, signedIn]);
  const saveStep = async () => {
    const advance = () => { if (step < 10) setStep(step + 1); else notify('Review complete'); };
    if (!server) { advance(); return; }
    if (sync === 'saving') return;
    if (!data.entities.length) { notify('Add at least one company before saving.'); return; }
    setSync('saving'); setServerErrors([]); setSavedAt('Saving to the database…');
    try {
      const snapshot = createSetupExport(group, { ...data, categories: data.categories || categoryDefaults }, []);
      const { result, data: fresh } = await saveToServer(snapshot, data);
      if (!result.saved) { setServerErrors(result.errors || []); setSavedAt('Not saved'); notify(`Not saved: ${(result.errors || []).length} problem(s)`); setSync('ready'); return; }
      apply(fresh); setSync('ready'); setSavedAt('Saved to the database'); notify('Saved to the database'); advance();
    } catch (error) {
      if (lostSession(error)) { setSync('signin'); notify('Please sign in again'); return; }
      setSync('ready'); setSavedAt('Not saved'); notify(error?.message || 'Could not reach the HRMS server');
    }
  };

  useEffect(() => {
    if (server) return undefined;
    if (group) { setSavedAt('In this session'); return undefined; }
    const timer = setTimeout(() => { localStorage.setItem('peak-tenant-onboarding-v3', JSON.stringify(data)); setSavedAt('Saved just now'); }, 250);
    return () => clearTimeout(timer);
  }, [data]);
  useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(''), 2600); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (!group && !server) setSavedAt('Saving…'); }, [data]);

  const completion = useMemo(() => [
    data.entities.length > 0 && data.entities.every((item) => item.signatories.length > 0),
    data.outlets.length > 0,
    data.registrations.length >= 4,
    data.entities.length > 0 && data.entities.every((entity) => data.banks.some((bank) => bank.entity === entity.id && bank.usage === 'Salary' && bank.status === 'Active')),
    data.departments.length > 0 && data.designations.length > 0,
    data.numbering.series.length > 0 && data.numbering.series.every((item) => item.prefix && item.next > 0),
    data.holidayCoverage && data.shifts.length > 0,
    data.users.some((item) => item.role === 'Master admin'),
    data.employeeImport.imported > 0,
    data.live,
  ], [data]);
  const progress = Math.round((completion.filter(Boolean).length / completion.length) * 100);
  const notify = (message) => setToast(message);
  const form = (model) => setModal({
    ...model,
    onSave: values => {
      const collection = ({ 'Add department': 'departments', 'Add designation': 'designations', 'Add grade': 'grades', 'Add outlet': 'outlets', 'Add shift': 'shifts', 'Add weekly off pattern': 'weeklyOffs' })[model.title];
      if (collection && values.code && data[collection].some(item => item.code === values.code.toUpperCase() && (collection !== 'outlets' || item.entity === selectedEntity))) return 'This code already exists. Choose a unique code.';
      if (values.from && values.to && values.to < values.from) return 'End date must follow the start date.';
      if (values.email && data.users.some(item => item.email.toLowerCase() === values.email.toLowerCase()) && model.title === 'Invite admin user') return 'An admin with this email already exists.';
      return model.onSave(values);
    },
  });
  const editRecord = (collection, row, fields) => form({
    title: 'Edit ' + ({ outlets: 'outlet', registrations: 'registration', designations: 'designation', grades: 'grade', shifts: 'shift', weeklyOffs: 'weekly off pattern', users: 'admin user' }[collection] || 'record'),
    fields: fields.map(field => ({ ...field, value: field.type === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(row[field.name] || '') ? row[field.name] : (Number.isNaN(Date.parse(row[field.name])) ? '' : new Date(row[field.name]).toISOString().slice(0, 10))) : row[field.name] || '', readOnly: field.name === 'code' })),
    onSave: values => {
      setData({ ...data, [collection]: data[collection].map(item => (row.id !== undefined ? item.id === row.id : item.code === row.code) ? { ...item, ...values } : item) });
      notify('Changes saved');
    },
  });
  const importRows = async (collection, file, entityId) => {
    try {
      if (!file.name.toLowerCase().endsWith('.csv')) throw new Error('Export the sheet as CSV before importing in this preview.');
      const records = parseCsvRecords(await file.text());
      if (!records.length) throw new Error('The file has no data rows.');
      const required = { entities: ['name', 'code', 'pan'], outlets: ['name', 'code', 'category', 'city'], registrations: ['type', 'scope', 'number'], departments: ['name', 'code'], designations: ['name', 'code'], shifts: ['name', 'code', 'start', 'end'], categories: ['name', 'code'] }[collection] || ['name', 'code'];
      const incoming = records.map((record, index) => {
        const value = { ...record, name: record.name || record.outlet_name, code: (record.code || '').toUpperCase(), id: crypto.randomUUID(), ...(collection === 'categories' ? { active: true, source: 'Custom' } : {}) };
        for (const key of required) if (!value[key]) throw new Error(`Row ${index + 2}: ${key} is required.`);
        if ((data[collection] || (collection === 'categories' ? categoryDefaults : []))?.some(item => value.code && item.code === value.code && (!entityId || item.entity === entityId))) throw new Error(`Code ${value.code} already exists. No rows were imported.`);
        if (collection === 'entities') Object.assign(value, { short: value.short || value.name, signatories: [], state: value.state || '', status: 'Active' });
        if (collection === 'outlets') Object.assign(value, { entity: entityId, status: 'Active', inside: value.inside || '—' });
        if (collection === 'registrations') Object.assign(value, { entity: entityId, status: value.status || 'Active', expires: value.expires || value.expires_on || '—' });
        if (collection === 'departments') Object.assign(value, { entities: data.entities.map(item => item.code), active: true, cost: value.cost || value.code });
        return value;
      });
      if (new Set(incoming.filter(item => item.code).map(item => item.code)).size !== incoming.filter(item => item.code).length) throw new Error('The file repeats a code. No rows were imported.');
      const combined = [...(data[collection] || (collection === 'categories' ? categoryDefaults : [])), ...incoming];
      if (collection === 'entities' || collection === 'outlets') for (const item of incoming) {
        const parentCode = collection === 'entities' ? item.parent_company_code : item.parent_outlet_code;
        if (parentCode) {
          const parent = combined.find(other => other.code === parentCode.toUpperCase() && (collection === 'entities' || other.entity === item.entity));
          if (!parent) throw new Error('Parent code ' + parentCode + ' was not found. No rows were imported.');
          item[collection === 'entities' ? 'parentEntityId' : 'parentOutletId'] = parent.id;
        }
      }
      setData({ ...data, [collection]: combined });
      notify(`${incoming.length} ${collection} imported`);
    } catch (error) { notify(error.message); }
  };
  const common = { reservedEmployeeCodes, data, update: setData, selected: selectedEntity, setSelected: setSelectedEntity, form, notify, editRecord, importRows };

  let content;
  if (step === 1) content = <StepEntities {...common} />;
  if (step === 2) content = <StepOutlets {...common} />;
  if (step === 3) content = <StepRegistrations {...common} />;
  if (step === 4) content = <StepBanks {...common} />;
  if (step === 5) content = <StepOrganisation {...common} />;
  if (step === 6) content = <StepNumbering {...common} />;
  if (step === 7) content = <StepTime {...common} />;
  if (step === 8) content = <StepUsers {...common} />;
  if (step === 9) content = <StepEmployees {...common} />;
  if (step === 10) content = <StepReview {...common} group={group} setStep={setStep} />;
  if ([2, 3, 4, 6, 9].includes(step) && !data.entities.length) {
    content = <Section title="Start with a legal entity" description="Company records belong to a legal entity in this group."><Empty icon={Building2} title="Add your first company" text="Create a legal entity before setting up outlets, registrations, payment accounts, employee numbers or imports." action={<Btn primary icon={Plus} onClick={() => setStep(1)}>Add legal entity</Btn>} /></Section>;
  }
  const [title, description, StepIcon] = steps[step - 1];

  return <div className={`tenant-onboarding ${group ? 'tenant-onboarding--branded' : ''}`} style={group ? { '--setup-accent': group.accent } : undefined}><div className="ob-top"><div className="ob-tenant"><span className="ob-tenant__mark">{group?.logo ? <img src={group.logo} alt={`${group.name} logo`} /> : <Building2 size={18} />}</span><div><strong>{group?.name || 'Hotel Vivek Group'}</strong><small>Tenant code · {group?.code || 'HV'}</small></div><ChevronDown size={14} /></div><div className="ob-top__center"><span className="ob-live-dot" />Setup workspace <Pill tone="violet">Draft</Pill></div><div className="ob-top__actions"><span className="ob-save-state"><Check size={13} />{savedAt}</span><Btn icon={Settings2} onClick={() => setMastersOpen(true)}>Masters</Btn><Btn onClick={onExit}>Save & exit</Btn></div></div><div className="ob-body"><aside className="ob-rail"><div className="ob-progress"><div><span>Tenant setup</span><strong>{progress}%</strong></div><div><i style={{ width: `${progress}%` }} /></div><small>{completion.filter(Boolean).length} of 10 sections ready</small></div><nav>{steps.map(([label, sub, Icon], index) => <button key={label} className={`${step === index + 1 ? 'active' : ''} ${completion[index] ? 'done' : ''}`} onClick={() => setStep(index + 1)}><span>{completion[index] ? <Check size={14} /> : <Icon size={15} />}</span><div><strong>{index + 1}. {label}</strong><small>{sub}</small></div>{step === index + 1 && <ChevronRight size={14} />}</button>)}</nav><div className="ob-rail__help"><CircleHelp size={17} /><div><strong>Need help?</strong><p>Setup guidance is contextual and never changes your data.</p></div></div></aside><main className="ob-main"><header className="ob-step-head"><div className="ob-step-head__icon"><StepIcon size={21} /></div><div><p>Step {step} of 10</p><h2>{title}</h2><span>{description}</span></div><div className="ob-step-head__actions"><Btn icon={ChevronLeft} disabled={step === 1} onClick={() => setStep(step - 1)}>Back</Btn><Btn primary disabled={server && sync !== 'ready'} onClick={saveStep} >{sync === 'saving' ? 'Saving…' : step === 10 ? (server ? 'Save' : 'Review complete') : 'Save & continue'}<ChevronRight size={15} /></Btn></div></header><div className="ob-main__content">{server && sync !== 'ready' && sync !== 'saving' ? <ServerSetupGate state={sync} message={syncMessage} onSignedIn={() => setSignedIn(true)} onRetry={loadFromServer} ui={{ Btn, Section }} /> : <>{server && <ServerErrors errors={serverErrors} onFix={s => setStep(wizardStepFor(s))} ui={{ Btn, Section }} />}{content}</>}</div></main></div>{toast && <div className="ob-toast"><CheckCircle2 size={17} /><span>{toast}</span></div>}<Modal model={modal} close={() => setModal(null)} />{mastersOpen && <MastersDrawer {...common} close={() => setMastersOpen(false)} />}</div>;
}
