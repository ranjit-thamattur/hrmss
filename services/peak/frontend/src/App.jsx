import { AdminLogin } from './AdminLogin.jsx';
import { clearDemoSession, readDemoSession } from './demoAdminSession.js';
import { useWorkspaceLaunch } from './useWorkspaceLaunch.js';
import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, ArrowRight, Building2, CheckCircle2, ChevronRight, Command, Copy, FileJson, Layers3, LayoutDashboard, LogOut, Mail, Menu, Plus, Search, Settings2, ShieldCheck, Users, X } from 'lucide-react';
import { Brand, Button, Field, Modal, Status } from './components.jsx';
import { GroupWizard } from './GroupWizard.jsx';
import { InvitationPage, InvitePreview } from './InvitationPage.jsx';
import { MetricsPanel } from './MetricsPanel.jsx';
import { configUploadUrl, portalMetricsUrl } from './runtimeConfig.js';
import { uploadConfiguration } from './configurationUpload.js';
import { canInvite, configurationSnapshot, DEPLOYMENT_STATES, invitationIdFromHash, loadPortal, prepareInvitation, saveConfiguration, savePortal } from './portalModel.js';

const tabs = [['overview', 'Overview', LayoutDashboard], ['tenants', 'Tenant workspaces', Building2], ['invitations', 'Admin invitations', Mail], ['integrations', 'Integration readiness', Settings2]];
function PortalApp({ onSignOut, sessionWarning }) {
  const [initial] = useState(() => loadPortal());
  const [tenants, setTenants] = useState(initial.tenants);
  const [invitations, setInvitations] = useState(initial.invitations);
  const [page, setPage] = useState('overview');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All deployments');
  const [editing, setEditing] = useState(null);
  const [detailsId, setDetailsId] = useState(() => new URLSearchParams(location.hash.slice(1)).get('tenant'));
  const [inviteTenantId, setInviteTenantId] = useState(initial.tenants.find(canInvite)?.id || initial.tenants[0]?.id || '');
  const [previewId, setPreviewId] = useState(() => invitationIdFromHash(location.hash));
  const [notice, setNotice] = useState(sessionWarning || initial.error);
  const openWorkspace = useWorkspaceLaunch(setNotice);
  const [mobileNav, setMobileNav] = useState(false);
  useEffect(() => {
    if (!mobileNav) return;
    const close = event => { if (event.key === 'Escape') setMobileNav(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobileNav]);
  useEffect(() => { const update = () => setPreviewId(invitationIdFromHash(location.hash)); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);
  const navigate = next => { setPage(next); setMobileNav(false); window.scrollTo({ top: 0 }); };
  const persist = (nextTenants, nextInvitations) => {
    try { savePortal(nextTenants, nextInvitations); setTenants(nextTenants); setInvitations(nextInvitations); return ''; }
    catch { return 'Could not save this preview. Browser storage may be blocked or full; your changes have not been applied.'; }
  };
  const configure = tenant => { setEditing(tenant || null); setDetailsId(null); navigate('wizard'); };
  const saveDraft = (draft, ready = false) => {
    try {
      const next = saveConfiguration(tenants, draft, ready);
      const problem = persist(next, invitations);
      if (problem) return problem;
      navigate('tenants'); setNotice(ready ? 'Configuration saved for review. Deployment and invitation remain separate, manual stages.' : 'Draft saved in this browser.');
      if (ready) setDetailsId(next[0].id);
      // Also save the configuration JSON to Peak's S3 bucket (pre-signed upload) when this environment has it.
      if (configUploadUrl) {
        const saved = next[0];
        setNotice(`Saved in this browser. Uploading ${saved.name || 'the configuration'} to Peak storage…`);
        uploadConfiguration(configurationSnapshot(saved), { endpoint: configUploadUrl })
          .then(() => setNotice(`${saved.name || 'Configuration'} saved and uploaded to Peak storage. ${ready ? 'Deployment and invitation remain separate, manual stages.' : ''}`.trim()))
          .catch(problem => setNotice(`Saved in this browser, but the upload to Peak storage failed: ${problem.message} Save again to retry.`));
      }
      return '';
    } catch (problem) { return problem.message; }
  };
  const invite = id => { setInviteTenantId(id); setDetailsId(null); navigate('invitations'); };
  const prepare = (id, recipient) => {
    try {
      const tenant = tenants.find(item => item.id === id);
      const record = prepareInvitation(tenant, recipient);
      return persist(tenants, [record, ...invitations]);
    } catch (problem) { return problem.message; }
  };
  const changeDemoStatus = (id, deploymentStatus) => {
    const next = tenants.map(item => item.id === id ? { ...item, deploymentStatus, updatedAt: new Date().toISOString() } : item);
    const problem = persist(next, invitations);
    setNotice(problem || 'Demo deployment status updated. No AWS resources were provisioned.');
  };
  if (previewId !== null) {
    const invitation = invitations.find(item => item.id === previewId);
    return <InvitePreview invitation={invitation} tenant={tenants.find(item => item.id === invitation?.tenantId)} onBack={() => { history.replaceState(null, '', location.pathname + location.search); setPreviewId(null); if (invitation) setInviteTenantId(invitation.tenantId); navigate('invitations'); }} />;
  }
  if (page === 'wizard') return <GroupWizard key={editing?.id || 'new'} original={editing} clients={tenants} onSave={draft => saveDraft(draft)} onLaunch={draft => saveDraft(draft, true)} onClose={() => navigate('tenants')} onSignOut={onSignOut} />;
  const details = tenants.find(item => item.id === detailsId);
  const shown = tenants.filter(item => `${item.name} ${item.code} ${item.industry}`.toLowerCase().includes(query.toLowerCase()) && (filter === 'All deployments' || item.deploymentStatus === filter));
  return <div className="portal"><aside id="platform-navigation" className={`sidebar ${mobileNav ? 'is-open' : ''}`}><div className="platform-brand"><span><Command size={23} /></span><div><strong>Peak</strong><small>PLATFORM ADMIN</small></div><button className="mobile-close icon-button" aria-label="Close navigation" onClick={() => setMobileNav(false)}><X size={18} /></button></div><p className="sidebar-label">YOUR PLATFORM</p><nav>{tabs.map(([id, label, Icon]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => navigate(id)}><Icon size={17} />{label}{id === 'tenants' && <span>{tenants.length}</span>}</button>)}</nav><div className="sidebar-note"><Layers3 size={25} /><h3>Independent workspaces.<br />One considered start.</h3><p>Configure tenants here. Their people and company setup live in their own applications.</p></div><footer><span className="avatar">PA</span><div><strong>Peak administrator</strong><small>admin · demo session</small></div></footer></aside>{mobileNav && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}<section className="portal-main"><header className="topbar"><button className="mobile-menu icon-button" aria-label="Open navigation" aria-expanded={mobileNav} aria-controls="platform-navigation" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumb"><span>Platform</span><ChevronRight size={13} /><strong>{tabs.find(item => item[0] === page)?.[1]}</strong></div><div><span className="mode-badge">UI preview · sample tenants</span><span className="avatar">PA</span><Button className="portal-signout" icon={LogOut} onClick={onSignOut} aria-label="Sign out of Peak admin"><span>Sign out</span></Button></div></header><main className="page">{notice && <div className="portal-notice" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16} /></button></div>}
      {page === 'overview' && <><div className="page-heading"><div><span className="eyebrow">PEAK HRMS / PLATFORM OPERATIONS</span><h1>Every workspace.<br className="small-break" /> A confident beginning.</h1><p>A clear view of your tenants, their readiness and the people getting started.</p></div><Button primary icon={Plus} onClick={() => configure()}>Onboard a group</Button></div><MetricsPanel tenants={tenants} invitations={invitations} onViewTenants={() => { setFilter('All deployments'); navigate('tenants'); }} onDependencies={() => navigate('integrations')} /><div className="section-title recent-title"><div><span className="eyebrow">YOUR CLIENT PORTFOLIO</span><h2>Workspaces taking shape.</h2></div><button className="text-button" onClick={() => navigate('tenants')}>View all tenants<ArrowRight size={14} /></button></div><TenantTable tenants={tenants.slice(0, 3)} invitations={invitations} onDetails={setDetailsId} onInvite={invite} onOpenWorkspace={openWorkspace} /></>}
      {page === 'tenants' && <><div className="page-heading"><div><span className="eyebrow">CLIENT WORKSPACES</span><h1>A home for every group.</h1><p>Configuration, deployment readiness and admin invitation are separate stages.</p></div><Button primary icon={Plus} onClick={() => configure()}>Onboard a group</Button></div><div className="directory-controls"><label><Search size={17} /><input aria-label="Search tenants" placeholder="Search tenant names or codes…" value={query} onChange={event => setQuery(event.target.value)} /></label><select aria-label="Filter deployment status" value={filter} onChange={event => setFilter(event.target.value)}>{['All deployments', ...DEPLOYMENT_STATES].map(value => <option key={value}>{value}</option>)}</select><span>{shown.length} of {tenants.length} sample tenants</span></div><TenantTable tenants={shown} invitations={invitations} onDetails={setDetailsId} onInvite={invite} onOpenWorkspace={openWorkspace} />{!shown.length && <div className="panel empty-state"><Search size={24} /><h2>No matching tenants</h2><p>Try another name or clear the deployment filter.</p><Button onClick={() => { setQuery(''); setFilter('All deployments'); }}>Clear filters</Button></div>}</>}
      {page === 'invitations' && <InvitationPage tenants={tenants} invitations={invitations} tenantId={inviteTenantId} onSelectTenant={setInviteTenantId} onPrepare={prepare} onDependencies={() => navigate('integrations')} />}
      {page === 'integrations' && <IntegrationReadiness onBack={() => navigate('overview')} />}
      <footer className="page-footer"><ShieldCheck size={14} /><span>Standalone Peak admin frontend. Tenant HRMS applications and backend services remain separate.</span></footer>
    </main></section>{details && <TenantDetails tenant={details} invitations={invitations} onClose={() => setDetailsId(null)} onOpenWorkspace={() => openWorkspace(details)} onConfigure={() => configure(details)} onInvite={() => invite(details.id)} onStatus={status => changeDemoStatus(details.id, status)} onDependencies={() => { setDetailsId(null); navigate('integrations'); }} />}</div>;
}

function TenantTable({ tenants, invitations, onDetails, onInvite, onOpenWorkspace }) {
  return <div className="panel tenant-table"><div className="tenant-table-head"><span>TENANT / GROUP</span><span>CONFIGURATION</span><span>DEPLOYMENT</span><span>ADMINISTRATOR</span><span /></div>{tenants.map(tenant => <article key={tenant.id}><button className="tenant-identity" onClick={() => onDetails(tenant.id)}><Brand client={tenant} /><span><strong>{tenant.name || 'Untitled group'}</strong><small>{tenant.code} · {tenant.industry}</small></span></button><div><strong>{tenant.configurationReady ? 'Ready for review' : 'Draft'}</strong><small>{tenant.entities.length} {tenant.entities.length === 1 ? 'company' : 'companies'} · {tenant.modules.length} modules</small></div><div><Status>{tenant.deploymentStatus}</Status><small>{tenant.usersCount} sample login users</small></div><div><strong>{tenant.admin || 'Not assigned'}</strong><small>{invitations.some(item => item.tenantId === tenant.id) ? 'Invitation preview prepared' : tenant.invitationStatus}</small></div><div className="tenant-actions"><Button primary disabled={tenant.deploymentStatus !== 'Ready'} onClick={() => onOpenWorkspace(tenant)}>Open workspace<ArrowRight size={14} /></Button><Button onClick={() => onDetails(tenant.id)}>View tenant<ChevronRight size={14} /></Button>{canInvite(tenant) ? <button className="text-button" onClick={() => onInvite(tenant.id)}><Mail size={13} />Invite admin</button> : <span className="waiting-label">Awaiting deployment</span>}</div></article>)}</div>;
}

function TenantDetails({ tenant, onClose, onConfigure, onInvite, onStatus, onDependencies, onOpenWorkspace }) {
  const [showJson, setShowJson] = useState(false);
  const [copyNotice, setCopyNotice] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(JSON.stringify(configurationSnapshot(tenant), null, 2)); setCopyNotice('Configuration preview copied.'); } catch { setCopyNotice('Copy is unavailable. Select the JSON below and copy it manually.'); } };
  return <Modal title="Tenant workspace" onClose={onClose} wide><div className="tenant-details"><div className="detail-brand"><Brand client={tenant} /><div><h3>{tenant.name || 'Untitled group'}</h3><p>{tenant.code} · {tenant.industry}</p></div><Status>{tenant.deploymentStatus}</Status></div><div className="detail-stages"><span className={tenant.configurationReady ? 'complete' : ''}><CheckCircle2 size={17} />Configuration</span><ArrowRight size={14} /><span className={canInvite(tenant) ? 'complete' : ''}><Building2 size={17} />Deployment ready</span><ArrowRight size={14} /><span><Mail size={17} />Manual admin invite</span></div><dl className="detail-grid">{[['Primary admin', tenant.admin || 'Not assigned'], ['Work email', tenant.email || 'Not supplied'], ['Application', tenant.appName], ['Login users', `${tenant.usersCount} (sample)`], ['Companies', tenant.entities.length], ['Modules', tenant.modules.join(', ')]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="detail-actions"><Button primary disabled={tenant.deploymentStatus !== 'Ready'} onClick={onOpenWorkspace}>Open workspace<ArrowRight size={14} /></Button><Button icon={Settings2} onClick={onConfigure}>Edit configuration</Button><Button icon={FileJson} onClick={() => setShowJson(value => !value)}>{showJson ? 'Hide configuration JSON' : 'Preview configuration JSON'}</Button><Button primary icon={Mail} disabled={!canInvite(tenant)} onClick={onInvite}>Invite first admin</Button></div>{showJson && <div className="json-preview"><div><span>Six-step configuration · frontend mock schema</span><Button icon={Copy} onClick={copy}>Copy JSON</Button></div>{copyNotice && <p role="status">{copyNotice}</p>}<pre tabIndex={0}>{JSON.stringify(configurationSnapshot(tenant), null, 2)}</pre></div>}<div className="dependency-callout"><ShieldCheck size={20} /><div><strong>Saving uploads the configuration; deployment is separate.</strong><p>On deployed stages each save stores this JSON in Peak's S3 bucket. The provisioning pipeline that reads it is not connected yet, so saving does not create a server or mark deployment ready.</p><button className="text-button" onClick={onDependencies}>View integration dependencies<ArrowRight size={13} /></button></div></div><details className="demo-controls"><summary>Demo controls · simulate readiness</summary><p>This only changes a local preview status. It does not provision infrastructure or verify AWS readiness.</p><label><span>Deployment status</span><select aria-label="Demo deployment status" value={tenant.deploymentStatus} onChange={event => onStatus(event.target.value)}>{DEPLOYMENT_STATES.map(value => <option key={value}>{value}</option>)}</select></label></details></div></Modal>;
}

function IntegrationReadiness({ onBack }) {
  const configured = !!portalMetricsUrl;
  const rows = [
    ['Cognito invitation delivery', 'Renjith / Aryaman', 'Pending contract', 'Tenant pool mapping, authorized invite action, first-admin claims and Cognito email template. No separate email service is needed.'],
    ['Live cross-tenant KPIs', 'Renjith / Aryaman', configured ? 'Endpoint configured' : 'Pending data source', 'An authorized aggregate endpoint for login-user counts across tenant pools. Configure VITE_PORTAL_METRICS_URL only after agreeing its response and authentication.'],
    ['Deployment readiness', 'Renjith', 'Demo states only', 'A trusted source of tenant deployment readiness. Real invitation eligibility must be enforced by the integration/backend service.'],
    ['Configuration upload to S3', 'Renjith', configUploadUrl ? 'Upload connected' : 'Browser only here', 'Each save uploads the configuration JSON through a pre-signed S3 POST (deployed stages). Still needed: sign-in in front of the portal and API, and the provisioning pipeline that reads the upload.'],
    ['Tenant sign-in redirect', 'Renjith / Aayush / Aryaman', 'Local demo connected', 'Open workspace hands selected demo branding to the separate tenant frontend on port 5173. Production still needs Cognito domain, app-client, callbacks, logout and server-side tenant resolution. No custom password page is built here.'],
  ];
  return <><div className="page-heading"><div><span className="eyebrow">DEVELOPER HANDOFF</span><h1>Clear boundaries.<br />Ready to connect.</h1><p>Frontend phases 1–4 are reviewable here. These dependencies belong to the agreed integration owners.</p></div><Button icon={ArrowLeft} onClick={onBack}>Overview</Button></div><section className="panel integration-list">{rows.map(([title, owner, state, detail]) => <article key={title}><span className="integration-icon"><Activity size={19} /></span><div><h2>{title}</h2><p>{detail}</p><small>Owner: {owner}</small></div><Status>{state}</Status></article>)}</section><div className="dependency-callout"><ShieldCheck size={22} /><div><strong>Preview data is not an authorization system.</strong><p>No AWS credentials, temporary passwords, setup keys or access tokens belong in this portal’s browser storage. Cognito and the API authorizer must validate identity and enforce access during integration.</p></div></div></>;
}

export default function App() {
  const [session, setSession] = useState(() => readDemoSession());
  const [expired, setExpired] = useState(false);
  const [warning, setWarning] = useState('');
  const signOut = () => { clearDemoSession(); setSession(null); setExpired(false); setWarning(''); };
  useEffect(() => {
    if (!session) return;
    const expire = () => { clearDemoSession(); setSession(null); setExpired(true); setWarning(''); };
    const check = () => { if (session.expiresAt <= Date.now()) expire(); };
    const timer = setTimeout(expire, Math.max(0, session.expiresAt - Date.now()));
    window.addEventListener('focus', check);
    return () => { clearTimeout(timer); window.removeEventListener('focus', check); };
  }, [session]);
  if (!session) return <AdminLogin expired={expired} onSignIn={(next, notice) => { setSession(next); setWarning(notice); setExpired(false); }} />;
  return <PortalApp key={session.issuedAt} sessionWarning={warning} onSignOut={signOut} />;
}
