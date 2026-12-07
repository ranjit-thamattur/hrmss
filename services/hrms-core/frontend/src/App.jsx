import { SingleEmployeeDialog } from './SingleEmployeeDialog.jsx';
import { emptyWorkspace, tenantEmployees } from './tenantWorkspaceModel.js';
import { useEffect, useMemo, useState } from 'react';
import {
  Activity, Bell, Building2, CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleUserRound, Clock3, Command, Download, Ellipsis, FileCheck2, Filter, Gauge, LayoutDashboard,
  Menu, MessageSquare, MessageSquarePlus, Plus, Search, Settings2, ShieldCheck, Sparkles, UserPlus, Users, X, Zap,
} from 'lucide-react';
import { activity, departments, employees, metrics } from './data.js';
import { GenericScreenRouter, screenMeta, workflowGroups } from './workflowScreens.jsx';
import { TenantOnboarding, loadHotelSetup } from './TenantOnboarding.jsx';
import { PeakBrainWorkspace, starterConversations } from './PeakBrain.jsx';
import { hotelClient } from './tenantPreviewDefaults.js';
import { GroupWorkspace } from './GroupWorkspace.jsx';
import { portalUrl, useDemoWorkspace } from './useDemoWorkspace.js';
import { TenantLogin } from './TenantLogin.jsx';

const screenDescriptions = {
  W2: 'Here’s what needs your attention today.',
  W4: 'Configure organisation masters without losing history.',
  W6: 'Manage people, assignments and employment records.',
  W10: 'Live workforce status across every location.',
  W26: 'Review sensitive HR changes with a complete audit trail.',
};

const mobileNavigation = [
  { id: 'W2', label: 'Home', icon: LayoutDashboard },
  { id: 'W6', label: 'People', icon: Users },
  { id: 'W10', label: 'Time', icon: CalendarCheck },
  { id: 'W26', label: 'Approvals', icon: FileCheck2 },
  { id: 'W3', label: 'Modules', icon: Command },
];

function Button({ children, tone = 'neutral', icon: Icon, className = '', ...props }) {
  return <button className={`button button--${tone} ${className}`} {...props}>{Icon && <Icon size={16} />}{children}</button>;
}

function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge--${tone}`}><span className="badge__dot" />{children}</span>;
}

function Avatar({ initials, large = false }) {
  return <span className={`avatar ${large ? 'avatar--large' : ''}`}>{initials}</span>;
}

function AppShell({ page, setPage, children, chatActive, recentChats, onOpenChat, onPlatform, onAddEmployee, canAddEmployee, client, onSignOut }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [page, chatActive]);
  const meta = screenMeta[page] || screenMeta.W2;
  const title = page === 'W2' ? 'Good morning, Niraj' : meta.title;
  const sub = screenDescriptions[page] || `${meta.group} workflow · ${client.name}`;
  return (
    <div className="app-shell" style={{ '--accent': client.accent }}>
      <aside className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}>
        <div className="brand"><span className="brand__mark"><Command size={19} /></span><span><strong>{client.appName}</strong><small>{client.name}</small></span></div>
        <button className="platform-entry" onClick={onPlatform}><Building2 size={14} />Back to Peak admin<ChevronRight size={13} /></button>
        <button className="platform-entry" onClick={onSignOut}>Switch role / sign out</button><section className="brain-nav" aria-label="Peak Brain conversations">
          <button className={`brain-nav__new ${chatActive ? 'active' : ''}`} onClick={() => onOpenChat(null)}><MessageSquarePlus size={17} /><span>New chat</span></button>
          <p>Recent chats</p>
          <div className="brain-nav__recent">{recentChats.slice(0, 6).map((chat) => <button key={chat.id} onClick={() => onOpenChat(chat.id)} className={chatActive && chat.current ? 'active' : ''}><MessageSquare size={13} /><span>{chat.title}</span></button>)}</div>
        </section>
        <nav className="nav nav--workflow" aria-label="Primary navigation">
          {workflowGroups.map((group) => <div className="nav__group" key={group.label}>
            <p className="nav__eyebrow">{group.label}</p>
            {group.screens.map(([id, label]) => (
              <button key={id} className={`nav__item nav__item--workflow ${page === id ? 'nav__item--active' : ''}`} onClick={() => setPage(id)}>
                <span className="nav__index">{id.slice(1)}</span><span>{label}</span>{id === 'W6' && <em>220</em>}{id === 'W26' && <em>14</em>}
              </button>
            ))}
          </div>)}
        </nav>
        <div className="sidebar__profile"><Avatar initials="NG" /><div><strong>Niraj Gurav</strong><small>Master administrator</small></div><Ellipsis size={17} /></div>
      </aside>
      {menuOpen && <button aria-label="Close menu" className="scrim" onClick={() => setMenuOpen(false)} />}
      <section className="workspace">
        <header className="topbar">
          <button className="icon-button topbar__menu" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className={`global-search ${searchOpen ? 'global-search--open' : ''}`}>
            <Search size={17} /><input aria-label="Search" placeholder="Search employees, actions or pages…" onFocus={() => setSearchOpen(true)} onBlur={() => setSearchOpen(false)} /><kbd>⌘ K</kbd>
          </div>
          <div className="topbar__actions"><button className="icon-button has-alert" aria-label="Notifications"><Bell size={19} /></button><button className="profile-pill"><Avatar initials="NG" /><ChevronDown size={14} /></button></div>
        </header>
        <main className={`page ${page === 'W4' ? 'page--onboarding' : ''} ${chatActive ? 'page--brain' : ''}`} key={`${page}-${chatActive ? 'chat' : 'screen'}`}>
          {page !== 'W4' && !chatActive && <div className="page-heading"><div><p className="eyebrow">{meta.id} · {meta.group}</p><h1>{title}</h1><p>{sub}</p></div><div className="page-heading__actions">{page === 'W6' && <><Button icon={Download}>Export</Button><Button tone="primary" icon={Plus} disabled={!canAddEmployee} onClick={onAddEmployee}>Add employee</Button></>}{page === 'W2' && <Button icon={Zap}>Quick action</Button>}</div></div>}
          {children}
        </main>
        <nav className="mobile-nav" aria-label="Mobile navigation">{mobileNavigation.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'active' : ''} onClick={() => setPage(id)}><Icon size={20} /><span>{label}</span></button>)}</nav>
      </section>
    </div>
  );
}

function Dashboard({ setPage }) {
  return <div className="dashboard-grid">
    <section className="metric-grid">{metrics.map((m, i) => <article className="metric-card lift-in" style={{ '--delay': `${i * 45}ms` }} key={m.label}><div className={`metric-card__icon metric-card__icon--${m.tone}`}>{i === 0 ? <Users /> : i === 1 ? <Activity /> : i === 2 ? <FileCheck2 /> : <Gauge />}</div><p>{m.label}</p><strong>{m.value}</strong><small>{m.delta}</small></article>)}</section>
    <section className="panel chart-panel"><div className="panel__head"><div><h2>Workforce overview</h2><p>Employees by department</p></div><button className="select-button">All locations <ChevronDown size={14} /></button></div><div className="bar-chart">{departments.map(([name, value, width]) => <div className="bar-row" key={name}><span>{name}</span><div><i style={{ width: `${width}%` }} /></div><strong>{value}</strong></div>)}</div><div className="chart-panel__foot"><span><i className="legend-dot" />Active workforce</span><button onClick={() => setPage('W6')}>View directory <ChevronRight size={14} /></button></div></section>
    <section className="panel attention-panel"><div className="panel__head"><div><h2>Needs attention</h2><p>Prioritised for you</p></div><Button className="compact" onClick={() => setPage('W26')}>View all</Button></div><div className="attention-list">{activity.map((item, i) => <button className="attention-item" key={item.title}><span className={`attention-item__icon tone-${item.tone}`}>{i === 0 ? <ShieldCheck /> : i === 1 ? <Clock3 /> : i === 2 ? <UserPlus /> : <CalendarCheck />}</span><span><strong>{item.title}</strong><small>{item.person} · {item.meta}</small></span><ChevronRight size={16} /></button>)}</div></section>
    <section className="panel schedule-panel"><div className="panel__head"><div><h2>Today</h2><p>Monday, 30 November</p></div><CalendarCheck size={18} /></div><div className="timeline"><div><time>10:30</time><span /><p><strong>Payroll readiness review</strong><small>Finance · Conference room</small></p></div><div><time>14:00</time><span /><p><strong>New joiner orientation</strong><small>6 employees · Ooty</small></p></div><div><time>16:30</time><span /><p><strong>Attendance exceptions</strong><small>13 unresolved records</small></p></div></div></section>
  </div>;
}

function EmployeeDrawer({ employee, onClose }) {
  if (!employee) return null;
  return <><button className="drawer-scrim" aria-label="Close employee details" onClick={onClose} /><aside className="detail-drawer" aria-label={`${employee.name} details`}><div className="detail-drawer__top"><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button><Button className="compact">Edit record</Button></div><div className="person-hero"><Avatar initials={employee.initials} large /><div><Badge tone="green">Active</Badge><h2>{employee.name}</h2><p>{employee.code} · {employee.role}</p></div></div><div className="drawer-tabs"><button className="active">Profile</button><button>Job & pay</button><button>Documents <em>1</em></button></div><div className="detail-section"><h3>Employment</h3><dl><dt>Entity</dt><dd>{employee.entity}</dd><dt>Location</dt><dd>{employee.location}</dd><dt>Department</dt><dd>{employee.department}</dd><dt>Grade</dt><dd>{employee.grade}</dd><dt>Date of joining</dt><dd>{employee.joined}</dd><dt>Shift</dt><dd>{employee.shift}</dd></dl></div><div className="detail-section"><h3>Personal & statutory</h3><dl><dt>Mobile</dt><dd>{employee.phone}</dd><dt>Language</dt><dd>{employee.language}</dd><dt>PAN</dt><dd className="mono">{employee.pan}</dd><dt>UAN</dt><dd className="mono">{employee.uan}</dd><dt>Bank</dt><dd>{employee.bank}</dd></dl></div><div className="drawer-footer"><Button icon={Activity}>Timeline</Button><Button tone="primary" icon={CalendarCheck}>Attendance</Button></div></aside></>;
}

function EmployeesPage({ setup }) {
  const added = tenantEmployees({ code: 'HV' }, setup, emptyWorkspace()).map(person => ({ ...person, initials: person.name.split(' ').map(word => word[0]).join('').slice(0, 2), role: setup.designations.find(item => item.code === person.designation)?.name || person.designation, entity: setup.entities.find(item => item.id === person.entity)?.short, location: setup.outlets.find(item => item.id === person.outlet)?.name, shift: 'Not assigned', language: '—', pan: 'Not captured', uan: 'Not captured', bank: 'Not captured' }));
  const records = [...employees, ...added];
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => records.filter((e) => `${e.name} ${e.code} ${e.role} ${e.department}`.toLowerCase().includes(query.toLowerCase())), [query, setup]);
  return <>
    <section className="panel employees-panel"><div className="toolbar"><label className="table-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, ID or designation" /></label><div className="toolbar__filters"><button className="select-button">All entities <ChevronDown size={14} /></button><button className="select-button">All locations <ChevronDown size={14} /></button><Button icon={Filter}>Filters</Button></div></div><div className="table-wrap"><table><thead><tr><th>Employee</th><th>Location</th><th>Department</th><th>Grade</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((employee) => <tr key={employee.id} onClick={() => setSelected(employee)}><td><div className="employee-cell"><Avatar initials={employee.initials} /><span><strong>{employee.name}</strong><small>{employee.code} · {employee.role}</small></span></div></td><td>{employee.location}</td><td>{employee.department}</td><td><span className="grade-chip">{employee.grade}</span></td><td>{employee.flag ? <Badge tone={employee.flag === 'No bank' ? 'red' : 'amber'}>{employee.flag}</Badge> : <Badge tone="green">Active</Badge>}</td><td><ChevronRight size={16} /></td></tr>)}</tbody></table></div><footer className="table-footer"><span>Showing <strong>1–{filtered.length}</strong> of {records.length} displayed records</span><span>Sample employees and locally added records</span></footer></section>
    <EmployeeDrawer employee={selected} onClose={() => setSelected(null)} />
  </>;
}

function OnboardingPage() {
  const [step, setStep] = useState(1);
  const steps = ['Personal', 'Employment', 'Access'];
  return <section className="form-layout"><aside className="stepper">{steps.map((name, i) => <button key={name} className={`${step === i + 1 ? 'active' : ''} ${step > i + 1 ? 'done' : ''}`} onClick={() => setStep(i + 1)}><span>{step > i + 1 ? <Check size={15} /> : i + 1}</span><div><strong>{name}</strong><small>{i === 0 ? 'Identity and contact' : i === 1 ? 'Role and assignment' : 'Login and permissions'}</small></div></button>)}</aside><div className="panel form-card"><div className="form-card__head"><span>Step {step} of 3</span><h2>{steps[step - 1]} information</h2><p>{step === 1 ? 'Enter the employee’s legal name and primary contact details.' : step === 2 ? 'Set the employer of record, workplace and reporting line.' : 'Optionally create a secure login and choose its data scope.'}</p></div>{step === 1 && <div className="form-grid"><Field label="First name" placeholder="e.g. Nandhini" required /><Field label="Last name" placeholder="e.g. Raman" required /><Field label="Date of birth" type="date" required /><Field label="Gender" select options={['Select gender', 'Female', 'Male', 'Other']} /><Field label="Mobile number" placeholder="+91" required /><Field label="Email address" type="email" placeholder="name@example.com" /><Field label="Preferred language" select options={['Tamil', 'English', 'Hindi']} /><Field label="PAN" placeholder="ABCDE1234F" /></div>}{step === 2 && <div className="form-grid"><Field label="Legal entity" select options={['Select entity', 'Vivek Hotels', 'Vivek Resorts', 'Vivek Foods']} required /><Field label="Work location" select options={['Select location', 'Ooty', 'Coonoor', 'Kotagiri']} required /><Field label="Department" select options={['Select department', 'Housekeeping', 'F&B Service', 'Kitchen', 'HR & Admin']} required /><Field label="Designation" select options={['Select designation', 'Room Attendant', 'Captain', 'Chef de Partie']} required /><Field label="Date of joining" type="date" required /><Field label="Grade" select options={['Select grade', 'G1', 'G2', 'G3', 'G4', 'M1']} /><Field label="Pay share" type="number" placeholder="100" suffix="%" /><Field label="Primary assignment" select options={['Yes', 'No']} /></div>}{step === 3 && <div className="access-choice"><div className="choice-card active"><span><CircleUserRound size={20} /></span><div><strong>Create employee login</strong><p>Give access to self-service, payslips, leave and personal details.</p></div><Check size={17} /></div><div className="form-grid"><Field label="Sign-in email" type="email" placeholder="name@hotelvivek.com" /><Field label="Role" select options={['Employee', 'HOD', 'HR', 'Payroll preparer']} /></div><div className="info-callout"><ShieldCheck size={18} /><p>A temporary password will be generated once. The employee must change it at first sign-in.</p></div></div>}<div className="form-card__footer"><Button onClick={() => setStep(Math.max(1, step - 1))} disabled={step === 1}>Back</Button><Button tone="primary" onClick={() => setStep(Math.min(3, step + 1))}>{step === 3 ? 'Create employee' : 'Continue'} <ChevronRight size={16} /></Button></div></div></section>;
}

function Field({ label, select, options = [], suffix, ...props }) {
  return <label className="field"><span>{label}{props.required && <em>*</em>}</span><div className="field__control">{select ? <select defaultValue={options[0]}>{options.map((o) => <option key={o}>{o}</option>)}</select> : <input {...props} />}{suffix && <b>{suffix}</b>}</div></label>;
}

function AttendancePage() {
  const cards = [['Present', '198', '90%', 'green'], ['On leave', '8', '4%', 'blue'], ['Absent', '9', '4%', 'red'], ['Missed punch', '5', '2%', 'amber']];
  return <div className="stack"><section className="status-grid">{cards.map(([label, value, pct, tone]) => <article className="panel status-card" key={label}><span className={`status-dot tone-${tone}`} /><div><p>{label}</p><strong>{value}</strong><small>{pct} of workforce</small></div></article>)}</section><section className="panel"><div className="panel__head"><div><h2>Live location status</h2><p>Last synced 2 minutes ago</p></div><Button icon={Activity}>View exceptions</Button></div><div className="location-list">{[['Ooty', 84, 78], ['Coonoor', 48, 44], ['Kotagiri', 39, 35], ['Mettupalayam', 27, 24], ['Coimbatore', 22, 17]].map(([name, total, present]) => <div key={name}><span><Building2 size={17} />{name}</span><div className="progress"><i style={{ width: `${present / total * 100}%` }} /></div><strong>{present}/{total}</strong><small>{Math.round(present / total * 100)}%</small></div>)}</div></section></div>;
}

function ApprovalsPage() {
  const [active, setActive] = useState(0);
  return <section className="approval-layout"><div className="panel approval-list"><div className="approval-list__head"><h2>Waiting for you</h2><Badge tone="amber">14 pending</Badge></div>{activity.concat(activity.slice(0, 2)).map((item, i) => <button key={`${item.title}-${i}`} className={active === i ? 'active' : ''} onClick={() => setActive(i)}><Avatar initials={item.person.split(' ').map((x) => x[0]).join('').slice(0, 2)} /><span><strong>{item.person}</strong><small>{item.title}</small><em>{item.meta}</em></span><ChevronRight size={16} /></button>)}</div><div className="panel approval-detail"><div className="approval-detail__head"><div><Badge tone="violet">Sensitive change</Badge><h2>{activity[active % activity.length].title}</h2><p>Requested by {activity[active % activity.length].person}</p></div><Ellipsis size={19} /></div><div className="change-comparison"><div><span>Current value</span><strong>Indian Bank ·· 1082</strong></div><ChevronRight size={18} /><div><span>Requested value</span><strong>HDFC Bank ·· 8240</strong></div></div><div className="audit-note"><ShieldCheck size={19} /><div><strong>Separation of duties enabled</strong><p>The requester cannot approve their own change. Your decision will be recorded in the audit log.</p></div></div><label className="comment-box"><span>Decision note <em>Optional</em></span><textarea placeholder="Add context for the audit trail…" /></label><div className="approval-detail__footer"><Button>Reject</Button><Button tone="primary" icon={Check}>Approve change</Button></div></div></section>;
}

function SetupPage() {
  const groups = [
    ['Organisation', 'Legal entities, locations and departments', Building2, '12 configured'],
    ['People structure', 'Designations, grades and employment types', Users, '28 configured'],
    ['Time & attendance', 'Shifts, weekly offs and holiday calendars', Clock3, '16 configured'],
    ['Policies', 'Leave types, rules and approval workflows', FileCheck2, '9 configured'],
    ['Payroll foundations', 'Bank accounts, calendars and number series', Gauge, '11 configured'],
    ['Access control', 'Roles, permissions and data scope', ShieldCheck, '7 roles'],
  ];
  return <div className="setup-grid">{groups.map(([title, desc, Icon, count], i) => <button className="panel setup-card" key={title}><span className={`setup-card__icon setup-card__icon--${i + 1}`}><Icon size={21} /></span><div><h2>{title}</h2><p>{desc}</p><small>{count}</small></div><ChevronRight size={18} /></button>)}</div>;
}

function HotelWorkspace({ client, session, onPlatform, onSignOut }) {
  const [hotelSetup, setHotelSetup] = useState(loadHotelSetup);
  const [addingEmployee, setAddingEmployee] = useState(false);
  const hotelRole = session.role;
  useEffect(() => { localStorage.setItem('peak-tenant-onboarding-v3', JSON.stringify(hotelSetup)); }, [hotelSetup]);
  const [page, setPage] = useState(session.role === 'employee' ? 'W25' : session.role === 'gm' ? 'W23' : session.role === 'head' ? 'W26' : 'W2');
  const [chat, setChat] = useState({ open: false, id: null });
  const [conversations, setConversations] = useState(() => {
    try { return JSON.parse(localStorage.getItem('peak-brain-conversations-v2')) || starterConversations; } catch { return starterConversations; }
  });
  useEffect(() => { localStorage.setItem('peak-brain-conversations-v2', JSON.stringify(conversations)); }, [conversations]);

  const navigate = (id) => { if (id === 'W1') { onSignOut(); return; } setChat({ open: false, id: null }); setPage(id); };
  const openChat = (id) => { setPage('W2'); setChat({ open: true, id }); };
  const saveConversation = (conversation) => {
    setConversations((items) => [conversation, ...items.filter((item) => item.id !== conversation.id)]);
    setChat({ open: true, id: conversation.id });
  };


  let content = <GenericScreenRouter id={page} go={setPage} />;
  if (page === 'W2') content = <Dashboard setPage={navigate} />;
  if (page === 'W4' || page === 'W5') content = <TenantOnboarding group={client} key={page} initialStep={page === 'W5' ? 9 : 1} reservedEmployeeCodes={employees.map(person => person.code)} value={hotelSetup} onChange={setHotelSetup} onExit={() => navigate('W2')} />;
  if (page === 'W6') content = <EmployeesPage setup={hotelSetup} />;
  if (page === 'W10') content = <AttendancePage />;
  if (page === 'W26') content = <ApprovalsPage />;

  if (chat.open) content = <PeakBrainWorkspace conversation={conversations.find((item) => item.id === chat.id)} onSave={saveConversation} onNavigate={navigate} />;

  const visibleChats = conversations.map((item) => ({ ...item, current: chat.open && item.id === chat.id }));
  return <>{addingEmployee && <SingleEmployeeDialog setup={hotelSetup} reservedCodes={employees.map(person => person.code)} onSave={setHotelSetup} onClose={() => setAddingEmployee(false)} />}<AppShell client={client} onSignOut={onSignOut} onAddEmployee={() => setAddingEmployee(true)} canAddEmployee={hotelRole === 'hr'} page={page} setPage={navigate} chatActive={chat.open} recentChats={visibleChats} onOpenChat={openChat} onPlatform={onPlatform}>{content}</AppShell></>;
}

function TenantApp() {
  const handoff = useDemoWorkspace();
  const [updatedClient, setUpdatedClient] = useState(null);
  const [session, setSession] = useState(null);
  const client = updatedClient || handoff.client || hotelClient;
  const backToPortal = () => {
    const url = new URL(portalUrl); url.hash = new URLSearchParams({ tenant: client.id }).toString();
    window.location.assign(url.href);
  };
  if (handoff.loading || (!handoff.client && handoff.error)) return <main className="tenant-entry-status"><Building2 size={30} /><h1>{handoff.loading ? 'Opening your workspace…' : 'Workspace could not be opened'}</h1><p>{handoff.error || 'Receiving the selected group’s demo configuration from Peak admin.'}</p>{!handoff.loading && <><button className="button" onClick={handoff.retry}>Retry handoff</button><a className="button button--primary" href={portalUrl}>Back to Peak admin</a></>}</main>;
  if (!session) return <>{handoff.error && <p role="status">{handoff.error}</p>}<TenantLogin client={client} onBack={backToPortal} onContinue={setSession} /></>;
  if (client.id === 'hotel-vivek') return <HotelWorkspace key={client.id + session.role} client={client} session={session} onPlatform={backToPortal} onSignOut={() => setSession(null)} />;
  return <GroupWorkspace key={client.id + session.role} client={client} onBack={backToPortal} onConfigure={backToPortal} onUpdate={setUpdatedClient} session={session} onSignOut={() => setSession(null)} />;
}

export default function App() {
  const [route, setRoute] = useState(() => window.location.hash);
  useEffect(() => {
    const changed = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  // A different launch fragment must never reuse the previous tenant's React state.
  return <TenantApp key={route} />;
}
