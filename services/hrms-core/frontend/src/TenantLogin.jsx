import { readState } from './features/attendance-leave/model.js';
import { useState } from 'react';
import { ArrowRight, Building2, Check, Globe2, KeyRound, Mail, Phone, ShieldCheck, Sparkles, UserRound, Users, X } from 'lucide-react';
import { createTenantSetup } from './TenantOnboarding.jsx';
import { emptyWorkspace, linkedHrEmployee, tenantEmployees } from './tenantWorkspaceModel.js';

export const workspaceRoles = [
  { id: 'master', name: 'Master admin', description: 'Company setup, users and workspace administration', icon: KeyRound },
  { id: 'hr', name: 'HR Manager', description: 'People, attendance, leave and payroll operations', icon: ShieldCheck },
  { id: 'head', name: 'Department head', description: 'Team attendance, leave and reviews', icon: Users },
  { id: 'gm', name: 'General Manager', description: 'Business overview and approvals', icon: Building2 },
  { id: 'employee', name: 'Employee', description: 'Your leave, payslips and timeline', icon: UserRound },
];

export function TenantLogin({ client, onContinue }) {
  const [role, setRole] = useState('hr');
  const [employee, setEmployee] = useState('');
  const [department, setDepartment] = useState('');
  const [savedDirectory] = useState(() => { try { return readState(client.id, localStorage).state.directory || []; } catch { return []; } });
  const [method, setMethod] = useState('');
  const directory = tenantEmployees(client, client.setupData || createTenantSetup(client), client.workspaceData || emptyWorkspace());
  const people = directory.length ? directory : savedDirectory;
  const selected = workspaceRoles.find(item => item.id === role);
  const enter = () => onContinue({ role, employeeId: role === 'employee' ? employee || people[0]?.id || '' : role === 'hr' ? linkedHrEmployee(client.workspaceData, directory)?.id || '' : '', department: role === 'head' ? department || people[0]?.department || '' : '' });
  return <div className="tl-screen" style={{ '--login-accent': client.accent }}>
    <section className="tl-story"><div className="tl-client-brand"><span>{client.logo ? <img src={client.logo} alt={`${client.name} logo`} /> : client.code}</span><div><strong>{client.appName}</strong><small>{client.name}</small></div></div><div className="tl-story-copy"><span><Sparkles size={13} />YOUR PEOPLE WORKSPACE</span><h1>{client.welcome || 'People operations, connected.'}</h1><p>{client.name}</p><small>{client.domain}.peakhr.app</small></div><footer><span><Building2 size={15} />{client.entities.length} companies</span><span><ShieldCheck size={15} />One connected group</span><span><Globe2 size={15} />{client.timezone}</span></footer></section>
    <section className="tl-entry"><div className="tl-card"><span className="tl-status"><i />Workspace ready</span><h2>Welcome to {client.appName}</h2><p>Choose a role to explore {client.name}.</p><div className="tl-role-list" role="group" aria-label="Choose workspace role">{workspaceRoles.map(({ id, name, description, icon: Icon }) => <button key={id} aria-pressed={role === id} className={role === id ? 'selected' : ''} onClick={() => { setRole(id); setEmployee(''); }}><span><Icon size={19} /></span><div><strong>{name}</strong><small>{description}</small></div><Check size={17} /></button>)}</div>{role === 'head' && people.length > 0 && <label className="tl-employee-select">Preview team department<select aria-label="Preview team department" value={department} onChange={event => setDepartment(event.target.value)}><option value="">{people[0].department} (default)</option>{[...new Set(people.map(person => person.department))].filter(Boolean).map(code => <option key={code} value={code}>{code}</option>)}</select></label>}{role === 'employee' && people.length > 0 && <label className="tl-employee-select">Preview employee<select aria-label="Preview employee" value={employee} onChange={e => setEmployee(e.target.value)}><option value="">{people[0].name} (default)</option>{people.map(person => <option key={person.id} value={person.id}>{person.name} · {person.code}</option>)}</select></label>}<button className="tl-continue" onClick={enter}>Continue as {selected.name}<ArrowRight size={17} /></button><div className="tl-divider"><span>or preview a sign-in method</span></div><div className="tl-methods"><button onClick={() => setMethod('Google')}><Globe2 size={15} />Google</button><button onClick={() => setMethod('Microsoft')}><Building2 size={15} />Microsoft</button><button onClick={() => setMethod('Phone OTP')}><Phone size={15} />Phone OTP</button></div><p className="tl-preview-note">Role selection is a frontend preview. No password or account connection is required.</p></div></section>
    {method && <div className="tl-method-layer"><button className="tl-scrim" aria-label="Close sign-in preview" onClick={() => setMethod('')} /><section role="dialog" aria-modal="true" aria-label={`${method} sign-in preview`}><button aria-label="Close" onClick={() => setMethod('')}><X size={18} /></button><span><KeyRound size={24} /></span><h2>{method} sign-in</h2><p>The production sign-in service will verify your {method === 'Phone OTP' ? 'phone number' : 'account'}. Continue here to preview the {selected.name} workspace.</p><button className="tl-continue" onClick={enter}>Continue preview<ArrowRight size={16} /></button></section></div>}
  </div>;
}
