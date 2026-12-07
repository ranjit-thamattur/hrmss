import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, Clock3, Copy, Download, ExternalLink, Mail, Send, ShieldCheck, UserRound, XCircle } from 'lucide-react';
import { createAdminInvitation, invitationEmail, invitationPreviewUrl, invitationState, readAdminInvitations, saveAdminInvitation, validateInviteRecipient } from './adminInvitation.js';
import './adminInvitation.css';

function Button({ children, primary, icon: Icon, ...props }) {
  return <button className={`pc-button ${primary ? 'pc-button--primary' : ''}`} {...props}>{Icon && <Icon size={16} />}{children}</button>;
}
function Brand({ client }) {
  return <span className="ai-brand-mark" style={{ color: client.accent || '#5148e5' }}>{client.logo ? <img src={client.logo} alt="" /> : client.code || 'HR'}</span>;
}
function Field({ label, ...props }) {
  return <label className="ai-field"><span>{label}</span><input {...props} /></label>;
}
function downloadEmail(invitation, url) {
  const objectUrl = URL.createObjectURL(new Blob([invitationEmail(invitation, url)], { type: 'message/rfc822' }));
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `${invitation.client.code.toLowerCase()}-admin-invitation-preview.eml`;
  document.body.appendChild(anchor);
  try { anchor.click(); } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000); }
}

export function AdminInvitation({ client, onBack, onOpenWorkspace }) {
  const [recipient, setRecipient] = useState({ name: client.admin || '', email: client.email || '', mobile: client.mobile || '' });
  const [hours, setHours] = useState('48');
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now());
  const linkInput = useRef(null);
  const url = invitation ? invitationPreviewUrl(invitation.id) : '';
  const state = invitationState(invitation, now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    try {
      const latest = readAdminInvitations().find(item => item.client.id === client.id);
      if (latest) { setInvitation(latest); setRecipient(latest.recipient); setHours(String((Date.parse(latest.expiresAt) - Date.parse(latest.createdAt)) / 3600000)); }
    } catch { setError('Saved invitations could not be loaded. Check this browser’s storage before trying again.'); }
  }, [client.id]);
  const prepare = event => {
    event.preventDefault(); setError(''); setNotice('');
    try {
      const next = createAdminInvitation(client, recipient, Number(hours));
      saveAdminInvitation(next); setInvitation(next);
      setNotice('Invitation preview prepared. No email has been sent.');
    } catch (problem) { setError(problem.message || 'Could not save the invitation in this browser.'); }
  };
  const revoke = () => {
    try { const next = { ...invitation, status: 'revoked' }; saveAdminInvitation(next); setInvitation(next); setNotice('This preview link has been revoked. You can prepare another invitation.'); setError(''); }
    catch { setError('Could not revoke the invitation. Browser storage may be blocked or full.'); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setNotice('Setup preview link copied.'); setError(''); }
    catch { linkInput.current?.focus(); linkInput.current?.select(); setError('Clipboard access is unavailable. The link is selected; copy it manually.'); }
  };
  return <div className="ai-page">
    <header className="ai-top"><button className="ai-back" onClick={onBack}><ArrowLeft size={16} />Client workspaces</button><span className="ai-preview-badge">Frontend preview</span></header>
    <main className="ai-main">
      <div className="ai-heading"><span className="ai-eyebrow">GROUP ONBOARDING / ADMIN ACCESS</span><h1>Give their admin a place to begin.</h1><p>Prepare a personal setup invitation for {client.name}.</p></div>
      <div className="ai-layout">
        <section className="ai-panel">
          <div className="ai-panel-heading"><span className="ai-icon"><UserRound size={20} /></span><div><h2>First administrator</h2><p>Details carried over from group onboarding.</p></div></div>
          {error && <p className="ai-error" role="alert">{error}</p>}
          {notice && <p className="ai-notice" role="status"><CheckCircle2 size={17} />{notice}</p>}
          {invitation && <div className="ai-invite-state"><span className={`ai-state ai-state--${state}`}><i />{{ prepared: 'Invitation prepared', revoked: 'Link revoked', expired: 'Link expired', 'preview-complete': 'Setup preview completed' }[state]}</span><span><Clock3 size={13} />Expires {new Date(invitation.expiresAt).toLocaleString()}</span></div>}
          <form onSubmit={prepare}>
            <fieldset disabled={state === 'prepared' || state === 'preview-complete'}>
              <Field label="Full name" required autoComplete="name" value={recipient.name} onChange={event => setRecipient({ ...recipient, name: event.target.value })} />
              <Field label="Work email" type="email" required autoComplete="email" value={recipient.email} onChange={event => setRecipient({ ...recipient, email: event.target.value })} />
              <Field label="Mobile number (optional)" type="tel" autoComplete="tel" placeholder="+91 90000 00001" value={recipient.mobile} onChange={event => setRecipient({ ...recipient, mobile: event.target.value })} />
              <label className="ai-field"><span>Preview link validity</span><select value={hours} onChange={event => setHours(event.target.value)}><option value="24">24 hours</option><option value="48">48 hours</option><option value="168">7 days</option></select></label>
            </fieldset>
            <div className="ai-access-note"><ShieldCheck size={18} /><div><strong>Initial master administrator</strong><p>The recipient reviews this group’s details before continuing setup.</p></div></div>
            {(!invitation || ['revoked', 'expired'].includes(state)) && <Button primary icon={Send} type="submit">{invitation ? 'Prepare new invitation' : 'Send invitation preview'}</Button>}
          </form>
          {invitation && <div className="ai-link-block"><label htmlFor="admin-setup-link">Administrator setup preview link</label><input ref={linkInput} id="admin-setup-link" readOnly value={url} /><div className="ai-actions"><Button icon={Copy} onClick={copy}>Copy link</Button><Button icon={Download} onClick={() => { try { downloadEmail(invitation, url); } catch { setError('Could not download the email preview. Please try again.'); } }}>Download email</Button>{['prepared', 'preview-complete'].includes(state) && <Button icon={XCircle} onClick={revoke}>Revoke link</Button>}</div>{state === 'prepared' && <Button primary icon={ExternalLink} onClick={() => { window.location.hash = `admin-setup=${invitation.id}`; }}>Preview admin setup</Button>}</div>}
          <p className="ai-local-note">Demo only: no email is delivered and no account is created. Links work in this browser profile on this site; they cannot onboard another person yet.</p>
          <button className="ai-text-link" onClick={onOpenWorkspace}>Open workspace preview instead<ArrowRight size={14} /></button>
        </section>
        <aside className="ai-mail-panel"><div className="ai-mail-label"><Mail size={15} />RECIPIENT EMAIL PREVIEW</div><div className="ai-mail-envelope"><div><span>To</span><strong>{recipient.email || 'Administrator’s work email'}</strong></div><div><span>Subject</span><strong>Set up administrator access for {client.name}</strong></div></div><div className="ai-mail-body"><div className="ai-mail-brand"><Brand client={client} /><strong>{client.appName || 'Peak'}<small>{client.name}</small></strong></div><h2>Your workspace starts with you.</h2><p>Hello {recipient.name || 'there'},</p><p>You’ve been nominated to set up administrator access for <strong>{client.name}</strong>. Review the workspace details and confirm your information to get started.</p><div className="ai-mail-summary"><Building2 size={17} /><div><strong>{client.name}</strong><span>{client.code} · First administrator setup</span></div></div><Button primary disabled={state !== 'prepared'} onClick={() => { window.location.hash = `admin-setup=${invitation.id}`; }}>Set up administrator access<ArrowRight size={15} /></Button><p className="ai-mail-footnote">{invitation ? `Preview expires ${new Date(invitation.expiresAt).toLocaleString()}.` : 'Prepare the invitation to activate its preview link.'} This email has not been sent.</p></div></aside>
      </div>
    </main>
  </div>;
}

export function AdminSetupPreview({ id, onBack, onOpenWorkspace }) {
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [mobile, setMobile] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    try { const found = readAdminInvitations().find(item => item.id === id); setInvitation(found || null); setMobile(found?.recipient.mobile || ''); }
    catch { setError('This browser could not load the invitation.'); }
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [id]);
  const state = invitationState(invitation, now);
  const unavailable = ['missing', 'revoked', 'expired'].includes(state);
  const complete = event => {
    event.preventDefault();
    try {
      const current = readAdminInvitations().find(item => item.id === id);
      if (invitationState(current) !== 'prepared') throw new Error('This invitation is no longer available. Request a new preview link.');
      if (!confirmed) throw new Error('Confirm that the workspace details are correct.');
      const problem = validateInviteRecipient({ ...current.recipient, mobile }, true);
      if (problem) throw new Error(problem);
      const next = { ...current, recipient: { ...current.recipient, mobile: mobile.trim() }, status: 'preview-complete' };
      saveAdminInvitation(next); setInvitation(next); setError('');
    } catch (problem) { setError(problem.message || 'Could not complete this preview.'); }
  };
  return <div className="ai-page ai-recipient-page"><header className="ai-top"><button className="ai-back" onClick={onBack}><ArrowLeft size={16} />Client workspaces</button><span className="ai-preview-badge">Setup preview · no account creation</span></header><main className="ai-recipient-layout"><aside className="ai-recipient-story"><Brand client={invitation?.client || {}} /><span className="ai-eyebrow">A WORKSPACE FOR YOUR PEOPLE</span><h1>{invitation?.client.name || 'Administrator setup'}</h1><p>A clear first step. A workspace that feels like yours.</p><ol><li><Check size={16} />Receive your invitation</li><li><ShieldCheck size={16} />Review your administrator details</li><li><Building2 size={16} />Continue to company setup</li></ol></aside><section className="ai-recipient-card">{unavailable ? <><span className="ai-icon"><XCircle size={24} /></span><h2>{state === 'expired' ? 'This preview link has expired.' : state === 'revoked' ? 'This preview link was revoked.' : 'Invitation not available here.'}</h2><p>{state === 'missing' ? 'Local demo invitations work only in the browser profile and site where they were prepared. Ask the platform administrator to open or prepare the invitation there.' : 'Ask the platform administrator to prepare a new invitation.'}</p>{error && <p className="ai-error" role="alert">{error}</p>}<Button onClick={onBack}>Back to client workspaces</Button></> : state === 'preview-complete' ? <><span className="ai-success-icon"><CheckCircle2 size={30} /></span><span className="ai-eyebrow">PREVIEW COMPLETE</span><h2>You’re ready for the next step.</h2><p>{invitation.recipient.name}, your administrator setup preview for {invitation.client.name} is complete.</p><p className="ai-local-note">No real administrator or login was created. Account verification and password setup will be connected to the backend during integration.</p><Button primary onClick={() => onOpenWorkspace(invitation)}>Open workspace preview<ArrowRight size={15} /></Button></> : <><span className="ai-eyebrow">YOUR INVITATION</span><h2>Set up your administrator access.</h2><p>Review the workspace and details supplied by your platform administrator.</p><div className="ai-access-note"><Building2 size={19} /><div><strong>{invitation.client.name}</strong><p>{invitation.client.code} · {invitation.client.country || 'India'} · Initial master administrator</p></div></div>{error && <p className="ai-error" role="alert">{error}</p>}<form onSubmit={complete}><Field label="Full name" readOnly value={invitation.recipient.name} /><Field label="Work email" type="email" readOnly value={invitation.recipient.email} /><Field label="Mobile number" type="tel" autoComplete="tel" required placeholder="+91 90000 00001" value={mobile} onChange={event => setMobile(event.target.value)} /><label className="ai-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>I confirm these workspace and administrator details are correct.</span></label><Button primary type="submit">Complete setup preview<ArrowRight size={15} /></Button></form><p className="ai-local-note">Interactive frontend preview. No setup key, password or authentication token is requested or stored.</p></>}</section></main></div>;
}
